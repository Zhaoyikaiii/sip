package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
)

// Setting holds the single local profile. Goal history is effective-dated so
// changing today's target never retroactively changes an earlier day.
type Setting struct{ ent.Schema }

func (Setting) Fields() []ent.Field {
	return []ent.Field{
		field.Int("id").Positive(),
		field.Enum("language").NamedValues("English", "en", "Chinese", "zh-CN").Default("en"),
		field.String("cup_name").NotEmpty().MaxLen(128),
		field.Int("cup_size_ml").Range(1, 5000),
		field.Int("daily_goal_ml").Range(100, 10000),
		field.String("work_start"),
		field.String("work_end"),
		field.Int("workdays_mask").Range(0, 127),
		field.Bool("lunch_enabled"),
		field.String("lunch_start"),
		field.String("lunch_end"),
		field.Bool("reminder_enabled"),
		field.Int("interval_minutes").Positive(),
		field.Bool("popup_on_remind"),
		field.Bool("quiet_when_goal_met").Default(true),
		field.String("paused_on").Default(""),
		field.Int64("dnd_until_ms").Default(0),
		field.Int64("baseline_ms"),
		field.Int("remaining_ml").Default(-1),
		field.Int("cup_revision").Default(0),
		field.Int64("last_alert_ms").Default(0),
		field.Int64("meeting_resume_ms").Default(0),
		field.JSON("meetings", []Meeting{}).Optional(),
		field.JSON("goal_history", map[string]int{}),
	}
}
