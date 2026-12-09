package db

import (
	"context"
	"errors"

	"sip/ent"
)

func (s *Store) SetCupLevel(ctx context.Context, ml int) error {
	return s.transaction(ctx, func(c *ent.Client) error {
		profile, err := c.Setting.Get(ctx, profileID)
		if err != nil {
			return err
		}
		if ml < 0 || ml > profile.CupSizeMl {
			return errors.New("level must be within cup capacity")
		}
		return profile.Update().SetRemainingMl(ml).Exec(ctx)
	})
}
