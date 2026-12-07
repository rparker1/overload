# Body tracker — short design (approved 2026-12-07)

**Why:** setup already asks for bodyweight, so track it over time, and let people track the body measurements they can actually take (not everyone can measure body fat or wants BMI).

**Goals**
- Bodyweight is always tracked, starting from the setup value.
- Setup gains one step: "What else do you want to track?" — waist, chest, arms, thighs, hips, body fat %, BMI. BMI asks for height once. Nothing ticked is fine.
- Progress gains a Lifts | Body switch. Body shows one trend per tracked measurement, today's entry and the history with delete.
- Settings: change what is tracked, and height.
- Pull-ups and dips (exercises that carry bodyweight): the weight box is **total weight**, pre-filled with bodyweight (+ the suggested added weight). Stored as added = total − bodyweight, so history, PRs and ranks are unchanged.

**Non-goals:** photos, goals/targets, XP for measurements, push-ups gaining a weight box.

**Approaches**
- Total weight box (picked by Ross) vs keep "added weight" box with bodyweight shown beside it. Picked total: matches how people think about the lift.
- Storage: new optional fields on the existing profile (`heightCm`, `track`, `measurements`) vs a new IndexedDB store. Picked profile fields: no database migration, backups keep working, old backups still import.

**My calls (builder)**
- BMI is worked out from bodyweight and height, never stored.
- A total below bodyweight is refused with a hint to update bodyweight; assisted pull-ups are out of scope.
- One entry per measurement per day; a second entry that day replaces the first.
- Ranges: lengths 10–300 cm, body fat 2–70 %, height 100–250 cm.
