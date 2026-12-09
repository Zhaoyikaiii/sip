package db

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"sip/ent"
	"sip/ent/memo"
)

func memoFrom(r *ent.Memo) Memo {
	return Memo{
		ID:        r.ID,
		Text:      r.Text,
		RemindAt:  r.RemindAtMs,
		Done:      r.Done,
		Reminded:  r.Reminded,
		CreatedAt: r.CreatedAtMs,
	}
}

func sortMemos(list []Memo) {
	slices.SortFunc(list, func(a, b Memo) int {
		if a.Done != b.Done {
			if !a.Done {
				return -1
			}
			return 1
		}
		if !a.Done {
			// Active memos: earliest reminder first; unscheduled memos after scheduled ones.
			aHas, bHas := a.RemindAt > 0, b.RemindAt > 0
			if aHas != bHas {
				if aHas {
					return -1
				}
				return 1
			}
			if aHas && a.RemindAt != b.RemindAt {
				if a.RemindAt < b.RemindAt {
					return -1
				}
				return 1
			}
		}
		if a.CreatedAt != b.CreatedAt {
			if a.CreatedAt > b.CreatedAt {
				return -1
			}
			return 1
		}
		return strings.Compare(a.ID, b.ID)
	})
}

func listMemos(ctx context.Context, c *ent.Client) ([]Memo, error) {
	rows, err := c.Memo.Query().All(ctx)
	if err != nil {
		return nil, err
	}
	list := make([]Memo, 0, len(rows))
	for _, r := range rows {
		list = append(list, memoFrom(r))
	}
	sortMemos(list)
	return list, nil
}

func (s *Store) SaveMemo(ctx context.Context, m Memo, now time.Time) (Memo, error) {
	if strings.TrimSpace(m.ID) == "" || len(m.ID) > 80 {
		return Memo{}, errors.New("invalid memo ID")
	}
	m.Text = strings.TrimSpace(m.Text)
	if m.Text == "" || utf8.RuneCountInString(m.Text) > 200 {
		return Memo{}, errors.New("memo text must be 1 to 200 characters")
	}
	if m.RemindAt < 0 {
		return Memo{}, errors.New("invalid reminder time")
	}
	var saved Memo
	err := s.transaction(ctx, func(c *ent.Client) error {
		existing, err := c.Memo.Get(ctx, m.ID)
		if err == nil {
			reminded := existing.Reminded
			if m.RemindAt == 0 || m.RemindAt > now.UnixMilli() {
				reminded = false
			}
			row, err := existing.Update().
				SetText(m.Text).
				SetRemindAtMs(m.RemindAt).
				SetDone(m.Done).
				SetReminded(reminded).
				Save(ctx)
			if err != nil {
				return err
			}
			saved = memoFrom(row)
			return nil
		}
		if !ent.IsNotFound(err) {
			return err
		}
		row, err := c.Memo.Create().
			SetID(m.ID).
			SetText(m.Text).
			SetRemindAtMs(m.RemindAt).
			SetDone(false).
			SetReminded(false).
			SetCreatedAtMs(now.UnixMilli()).
			Save(ctx)
		if err != nil {
			return err
		}
		saved = memoFrom(row)
		return nil
	})
	return saved, err
}

func (s *Store) ToggleMemo(ctx context.Context, id string) error {
	return s.transaction(ctx, func(c *ent.Client) error {
		row, err := c.Memo.Get(ctx, id)
		if ent.IsNotFound(err) {
			return nil
		}
		if err != nil {
			return err
		}
		return row.Update().SetDone(!row.Done).Exec(ctx)
	})
}

func (s *Store) DeleteMemo(ctx context.Context, id string) error {
	return s.transaction(ctx, func(c *ent.Client) error {
		_, err := c.Memo.Delete().Where(memo.IDEQ(id)).Exec(ctx)
		return err
	})
}

// ClaimDueMemos atomically marks due undone memos as reminded and returns them for delivery.
func (s *Store) ClaimDueMemos(ctx context.Context, now time.Time) ([]Memo, string, error) {
	var due []Memo
	lang := "en"
	err := s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err == nil {
			lang = string(profile.Language)
		}
		rows, err := c.Memo.Query().Where(
			memo.DoneEQ(false),
			memo.RemindedEQ(false),
			memo.RemindAtMsGT(0),
			memo.RemindAtMsLTE(now.UnixMilli()),
		).Order(ent.Asc(memo.FieldRemindAtMs)).All(ctx)
		if err != nil {
			return err
		}
		for _, r := range rows {
			if err := r.Update().SetReminded(true).Exec(ctx); err != nil {
				return err
			}
			m := memoFrom(r)
			m.Reminded = true
			due = append(due, m)
		}
		return nil
	})
	return due, lang, err
}
