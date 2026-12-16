#!/bin/bash
set -o pipefail
find "$HOME/Downloads" \( -name '.*' -o -iname '*.app' \) -prune -o -type f -print0 |
  /usr/bin/perl -0ne 'chomp; $e = /(\.[^.\/]+)\z/ ? lc $1 : "(no extension)"; $e =~ s/[[:cntrl:]]/?/g; print "$e\n"' |
  sort | uniq -c | sort -nr
