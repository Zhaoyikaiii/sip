package main

import (
	"context"
	"log"
	"sync"
	"time"

	"github.com/egoist/mygo"

	"sip/internal/db"
	"sip/internal/reminder"
	"sip/internal/service"
	"sip/internal/tray"
)

func main() {
	mygo.App.SetName("Sip")
	if !mygo.App.RequestSingleInstanceLock() {
		return
	}
	mygo.App.SetActivationPolicy(mygo.ActivationPolicyAccessory)
	mygo.App.OnWindowAllClosed(func() {})
	var api service.Hydration
	mygo.Bind(&api)

	ctx, cancel := context.WithCancel(context.Background())
	var workers sync.WaitGroup
	var store *db.Store
	mygo.App.OnBeforeQuit(func(*mygo.QuitEvent) { cancel() })
	mygo.App.WhenReady(func() {
		path, err := db.DefaultPath()
		if err != nil {
			log.Fatal(err)
		}
		store, err = db.Open(path, time.Now())
		if err != nil {
			log.Fatal(err)
		}
		engine := service.Connect(&api, store, time.Now)
		initial, err := api.GetDashboard(ctx)
		if err != nil {
			log.Fatal(err)
		}
		panel, err := tray.New(&api, initial)
		if err != nil {
			log.Fatal(err)
		}
		engine.SetDeliverer(panel.Remind)
		workers.Go(func() {
			for {
				select {
				case <-ctx.Done():
					return
				case <-engine.Changed():
					data, err := api.GetDashboard(ctx)
					if err == nil {
						panel.Refresh(data)
					} else if ctx.Err() == nil {
						log.Print(err)
					}
				}
			}
		})
		var delivering sync.Mutex
		workers.Go(func() {
			reminder.Run(ctx, func() {
				alert, err := engine.Tick(ctx)
				if err != nil && ctx.Err() == nil {
					log.Print(err)
				}
				// System authorization can remain open. Continue ticking and
				// refreshing the tooltip while a notification awaits delivery.
				if alert != nil && delivering.TryLock() {
					workers.Go(func() {
						defer delivering.Unlock()
						panel.Remind(ctx, *alert, true)
					})
				}
			})
		})
	})

	err := mygo.App.Run()
	cancel()
	workers.Wait()
	if store != nil {
		if e := store.Close(); e != nil {
			log.Print(e)
		}
	}
	if err != nil {
		log.Fatal(err)
	}
}
