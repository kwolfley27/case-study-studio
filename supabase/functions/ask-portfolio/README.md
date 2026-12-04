# ask-portfolio

Answers questions typed into "Ask my portfolio" on katelynwolfley.design, using only what Katelyn has written.

- `knowledge.json` is everything it knows: her written answers, timeline, tools and the countries she's been to.
  It's built from the portfolio repo, so after changing any answer there, rebuild it and merge:

  ```
  cd katelynwolfley-portfolio
  npx esbuild scripts/build-ask-knowledge.ts --bundle --platform=node --outfile=/tmp/k.cjs
  node /tmp/k.cjs ../case-study-studio
  ```

  Merging a change in this folder redeploys the function (GitHub Actions, "Deploy Supabase functions").
- If the answer isn't in the knowledge, it replies "Actually, I don't know about that one. You should ask me directly at katelynwolfley@gmail.com."
- Secrets stay in Supabase: `ANTHROPIC_API_KEY` (shared with the Studio). Optional: `ASK_MODEL` (defaults to claude-haiku-5-5).
- Only answers calls from katelynwolfley.design (plus local and Cloudflare preview builds), 20 questions per visitor per 10 minutes.
