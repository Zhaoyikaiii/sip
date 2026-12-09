package schema

// Meeting stores absolute instants and the user's reminder preference for this event.
type Meeting struct {
	ID      string `json:"id"`
	Start   int64  `json:"start"`
	End     int64  `json:"end"`
	Lead    int    `json:"lead"`
	KeepOne bool   `json:"keepOne"`
}
