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
		engine.SetMemoDeliverer(panel.RemindMemo)
		engine.SetShortcutController(panel.BindShortcut, panel.SuspendShortcut)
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
		workers.Go(func() {
			reminder.Run(ctx, func() {
				// Later ticks can still refresh the tray and cancel outstanding
				// authorization at a meeting boundary while the sender is waiting.
				workers.Go(func() {
					if _, err := engine.Tick(ctx); err != nil && ctx.Err() == nil {
						log.Print(err)
					}
				})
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
