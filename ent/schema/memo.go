package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// Memo stores a lightweight user todo with an optional scheduled reminder time.
type Memo struct{ ent.Schema }

func (Memo) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").NotEmpty().MaxLen(80).Immutable(),
		field.String("text").NotEmpty().MaxLen(200),
		field.Int64("remind_at_ms").Default(0),
		field.Bool("done").Default(false),
		field.Bool("reminded").Default(false),
		field.Int64("created_at_ms").Immutable(),
	}
}

func (Memo) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("done", "reminded", "remind_at_ms"),
	}
}
