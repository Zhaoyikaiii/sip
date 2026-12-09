package main

import (
	"context"
	_ "embed"
	"encoding/json"
	"log"
	"sync"
	"time"

	"github.com/egoist/mygo"

	"sip/internal/db"
	"sip/internal/reminder"
	"sip/internal/service"
	"sip/internal/tray"
	"sip/internal/updater"
)

//go:embed mygo.json
var mygoManifest []byte

func resolveAppVersion() string {
	if v := mygo.App.Version(); v != "" {
		return v
	}
	var meta struct {
		Version string `json:"version"`
	}
	if err := json.Unmarshal(mygoManifest, &meta); err == nil && meta.Version != "" {
		return meta.Version
	}
	return "0.0.0"
}

func main() {
	mygo.App.SetName("Sip")
	if !mygo.App.RequestSingleInstanceLock() {
		return
	}
	updater.CleanLeftovers()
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
		engine.SetLifecycleContext(ctx)
		upd := updater.New(updater.Options{
			CurrentVersion: resolveAppVersion(),
			IsDev:          mygo.IsDev(),
			OnQuit:         mygo.App.Quit,
			OnRelaunch:     func() { mygo.App.Relaunch() },
			OnOpenURL:      mygo.Shell.OpenExternal,
		})
		service.AttachUpdater(&api, upd)
		initial, err := api.GetDashboard(ctx)
		if err != nil {
			log.Fatal(err)
		}
		panel, err := tray.New(&api, initial)
		if err != nil {
			log.Fatal(err)
		}
		upd.SetOnChange(panel.RefreshUpdate)
		engine.SetDeliverer(panel.Remind)
		engine.SetMemoDeliverer(panel.RemindMemo)
		engine.SetFocusDeliverer(panel.RemindFocus)
		engine.SetShortcutController(panel.BindShortcut, panel.SuspendShortcut)
		workers.Go(func() {
			<-ctx.Done()
			engine.Stop()
		})
		workers.Go(func() {
			upd.RunBackground(ctx)
		})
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
