package db

import (
	"context"
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"entgo.io/ent/dialect"
	entsql "entgo.io/ent/dialect/sql"
	_ "modernc.org/sqlite"

	"sip/ent"
)

type Store struct{ client *ent.Client }

func DefaultPath() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "sip", "sip.db"), nil
}

func Open(path string, now time.Time) (*Store, error) {
	dsn := path
	if path == ":memory:" {
		dsn = "file::memory:"
	} else if !strings.HasPrefix(path, "file:") {
		absolute, err := filepath.Abs(path)
		if err != nil {
			return nil, err
		}
		if err := os.MkdirAll(filepath.Dir(absolute), 0700); err != nil {
			return nil, err
		}
		file, err := os.OpenFile(absolute, os.O_CREATE|os.O_RDWR, 0600)
		if err != nil {
			return nil, err
		}
		if err := file.Close(); err != nil {
			return nil, err
		}
		name := filepath.ToSlash(absolute)
		if filepath.VolumeName(absolute) != "" && !strings.HasPrefix(name, "/") {
			name = "/" + name
		}
		u := url.URL{Scheme: "file", Path: name}
		dsn = u.String()
	}
	separator := "?"
	if strings.Contains(dsn, "?") {
		separator = "&"
	}
	// modernc re-applies connection-local pragmas whenever a connection is opened.
	dsn += separator + "_pragma=foreign_keys(ON)&_pragma=busy_timeout(5000)"
	conn, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	conn.SetMaxOpenConns(1)
	store := &Store{client: ent.NewClient(ent.Driver(entsql.OpenDB(dialect.SQLite, conn)))}
	if err := store.initialize(context.Background(), conn, now); err != nil {
		_ = store.Close()
		return nil, fmt.Errorf("open Sip database: %w", err)
	}
	return store, nil
}

func (s *Store) Close() error { return s.client.Close() }

func (s *Store) initialize(ctx context.Context, conn *sql.DB, now time.Time) error {
	var mode string
	if err := conn.QueryRowContext(ctx, "PRAGMA journal_mode = WAL").Scan(&mode); err != nil {
		return err
	}
	if mode != "wal" && mode != "memory" {
		return fmt.Errorf("SQLite journal mode %q", mode)
	}
	if err := s.client.Schema.Create(ctx); err != nil {
		return err
	}
	exists, err := s.client.Setting.Query().Exist(ctx)
	if err != nil || exists {
		return err
	}

	prefs := Defaults()
	create := s.client.Setting.Create().SetID(profileID).SetBaselineMs(now.UnixMilli()).
		SetRemainingMl(prefs.CupSizeML).
		SetGoalHistory(map[string]int{"0001-01-01": prefs.DailyGoalML})
	setPreferences(create.Mutation(), prefs)
	return create.Exec(ctx)
}

func (s *Store) transaction(ctx context.Context, fn func(*ent.Client) error) error {
	tx, err := s.client.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := fn(tx.Client()); err != nil {
		return err
	}
	return tx.Commit()
}
