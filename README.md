# hookinstall-cli

Copies hook scripts from a versioned directory into `.git/hooks`, marks each
one executable, and leaves hooks that already exist alone unless `--force` is
passed. Names outside git's documented hook list are reported and skipped, so
a stray notes file in the hooks directory is harmless.

```
node --experimental-strip-types src/cli.ts hooks/ --force
```

Without `--force` the run is a no-op on repositories that already carry the
hook. The tool never deletes hooks and never touches the index.

Tests: `node --experimental-strip-types --test tests/`.

Clone with `git clone https://github.com/omhrm1234/hookinstall-cli` to get
the sample hooks directory.
