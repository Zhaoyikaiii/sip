package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// FocusSession persists completed Pomodoro focus and break sessions for stats.
type FocusSession struct{ ent.Schema }

func (FocusSession) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").NotEmpty().MaxLen(80).Immutable(),
		field.String("kind").Default("focus").Immutable(),
		field.String("label").Default("").MaxLen(80).Immutable(),
		field.Int("planned_sec").Positive().Immutable(),
		field.Int("actual_sec").NonNegative().Immutable(),
		field.Bool("completed").Default(true).Immutable(),
		field.Int64("started_at_ms").Immutable(),
		field.Int64("ended_at_ms").Immutable(),
	}
}

func (FocusSession) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("ended_at_ms"),
		index.Fields("kind", "ended_at_ms"),
	}
}
