import { IconPlayerPauseFilled, IconPlayerPlayFilled, IconPlayerStopFilled } from '@tabler/icons-react'
import { inGetReady, readyLeft, timerSeconds } from '../domain/timer'
import type { SetTimer as Timer } from '../domain/types'
import { fmtDuration } from '../domain/units'

let audio: AudioContext | null = null
/** iOS only lets a page make sound after a tap, so the context is created on the play tap. */
export function primeAudio() {
  const Ctx = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!audio && Ctx) audio = new Ctx()
  void audio?.resume()
}
export function beep() {
  if (!audio) return
  const osc = audio.createOscillator(), gain = audio.createGain()
  osc.frequency.value = 880
  gain.gain.setValueAtTime(0.25, audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.2)
  osc.connect(gain).connect(audio.destination)
  osc.start(); osc.stop(audio.currentTime + 0.2)
}

/** Ring countdown (or count-up with no target) for the set being timed. */
export function SetTimer({ t, now, name, onPause, onResume, onStop }:
  { t: Timer; now: number; name: string; onPause: () => void; onResume: () => void; onStop: () => void }) {
  const secs = timerSeconds(t, now)
  const ready = inGetReady(t, now)
  const shown = t.target != null ? Math.max(0, t.target - secs) : secs
  const frac = t.target ? Math.min(1, secs / t.target) : 0
  const C = 2 * Math.PI * 84
  return (
    <div className="set-timer">
      <div className="set-timer-ring" role="timer" aria-label={`${name} timer`}>
        <svg viewBox="0 0 190 190" aria-hidden="true">
          <circle cx="95" cy="95" r="84" className="track" />
          {t.target != null && <circle cx="95" cy="95" r="84" className="bar" strokeDasharray={C} strokeDashoffset={C * frac} transform="rotate(-90 95 95)" />}
        </svg>
        <div className="set-timer-read">
          {ready ? <><span className="num big">{readyLeft(t, now)}</span><span className="lb">Get ready</span></>
            : <><span className="num big">{fmtDuration(shown)}</span><span className="lb">{t.target != null ? 'left' : 'elapsed'}</span></>}
        </div>
      </div>
      <div className="two">
        {t.runningSince != null
          ? <button type="button" className="pill glass" onClick={onPause}><IconPlayerPauseFilled size={15} />Pause timer</button>
          : <button type="button" className="pill glass" onClick={onResume}><IconPlayerPlayFilled size={15} />Resume timer</button>}
        <button type="button" className="btn-primary" onClick={onStop}><IconPlayerStopFilled size={15} />Stop and log</button>
      </div>
    </div>
  )
}
