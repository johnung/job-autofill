# Job Autofill

A Firefox extension that fills job application forms on Greenhouse, from a
profile stored only on your computer. Nothing happens until you click
**Fill**, and it never submits anything.

> **Work in progress.** Greenhouse works today; Ashby and Lever are next,
> then a signed Firefox build and a Chrome build. See
> [docs/PLAN.md](docs/PLAN.md).

## In short

- Fills name, email, phone, city, links, and saved answers to common
  questions. Leaves anything it isn't sure about for you.
- Never fills address, ZIP, work authorization, sponsorship, legal
  attestations or self-identification questions. Never attaches files,
  solves CAPTCHAs, clicks Submit or makes network requests.
- Your profile lives in the extension's local storage, which is **not
  encrypted**.

## Try it

See [docs/DEVELOPING.md](docs/DEVELOPING.md) to build it and load it
temporarily in Firefox.

A full README (data flow, privacy design, known limits) comes with the last
milestone.

## License

[MIT](LICENSE)
