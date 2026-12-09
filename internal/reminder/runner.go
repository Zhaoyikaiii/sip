package reminder

import (
	"context"
	"time"
)

const pollInterval = 15 * time.Second

// Run wakes the scheduler every 15 seconds. The callback reads its clock
// after acquiring the timer lock, ignoring the timestamp of a queued tick.
func Run(ctx context.Context, tick func()) {
	ticker := time.NewTicker(pollInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			tick()
		}
	}
}
