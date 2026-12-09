package schema

// Meeting represents a scheduled meeting window during which reminders stay silent.
type Meeting struct {
	ID       string `json:"id"`
	Title    string `json:"title,omitempty"`
	Start    int64  `json:"start"`
	End      int64  `json:"end"`
	Reminded bool   `json:"reminded,omitempty"`
}
