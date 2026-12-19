# Contributing to Read Along

Thanks for helping! Keep it **free, local and private**.

1. Fork, branch, and keep changes small.
2. Run `node eval/test_text.mjs` (must pass). If you touch speech text or voices, also run
   `python eval/clarity_eval.py` and include the summary table in your PR.
3. No remote services, analytics or paid APIs in the default path.
4. Plain JavaScript (no build step) for the extension; standard-library-first Python for the companion.
