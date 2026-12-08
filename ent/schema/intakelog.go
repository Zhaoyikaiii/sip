package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// IntakeLog snapshots the user's cup at the time of the drink. A client-issued
// ID makes it safe to retry an IPC call whose reply was lost.
type IntakeLog struct{ ent.Schema }

func (IntakeLog) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").NotEmpty().MaxLen(80).Immutable(),
		field.Int64("at_ms").Immutable(),
		field.String("cup_name").NotEmpty().Immutable(),
		field.Int("amount_ml").Positive().Immutable(),
		field.Bool("half").Immutable(),
	}
}

func (IntakeLog) Indexes() []ent.Index {
	return []ent.Index{index.Fields("at_ms")}
}
