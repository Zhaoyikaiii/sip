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
		field.Int("sip_size_ml").Range(10, 500).Default(50),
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
		field.Int("pre_meeting_minutes").Default(15),
		field.Int("focus_minutes").Range(1, 120).Default(25),
		field.Int("short_break_minutes").Range(1, 60).Default(5),
		field.Int("long_break_minutes").Range(1, 60).Default(15),
		field.Int("focus_cycles").Range(1, 12).Default(4),
		field.Bool("focus_quiet_hydration").Default(true),
		field.Bool("focus_drink_on_break").Default(true),
		field.String("global_shortcut").Default("Alt+Shift+S").MaxLen(64),
		field.Bool("remember_position").Default(false),
		field.Bool("has_window_pos").Default(false),
		field.Int("window_x").Default(0),
		field.Int("window_y").Default(0),
		field.String("paused_on").Default(""),
		field.Int64("dnd_until_ms").Default(0),
		field.Int64("baseline_ms"),
		field.Int("remaining_ml").Default(-1),
		field.Int64("meeting_resume_ms").Default(0),
		field.JSON("meetings", []Meeting{}).Optional(),
		field.JSON("goal_history", map[string]int{}),
	}
}
