"""Small Python adapter that mirrors gole-core's function names.

IMPORTANT: there is no official Python package listed by eSetu (checked 2026-12-19,
see docs/sources.md). This adapter only reproduces the documented *text* rules:
  - a whole part with an odd number of digits gets a 0 on the left (123 -> 0123)
  - a fraction with an odd number of digits gets a 0 on the right (12.5 -> 12.50)
  - digits are then read in pairs; one pair = one Gole digit
It contains NO symbol table and draws nothing. It is verified against gole-core with
tests/data/expected_from_gole_core.json (made by scripts/gen_expected.mjs).
Swap it for an official package, if one appears, by changing the import in your code.

Scope: plain non-negative numbers such as "123" or "12.5". Signs, separators, mixed text,
dates and rounding options are NOT handled here (use gole-core in Node for those).
"""
import re

_PLAIN = re.compile(r"^\d+(\.\d+)?$")


def _pad(value):
    s = str(value).strip()
    if not _PLAIN.match(s):
        raise ValueError("adapter supports plain non-negative numbers only: %r" % (value,))
    whole, _, frac = s.partition(".")
    if len(whole) % 2:
        whole = "0" + whole
    if len(frac) % 2:
        frac = frac + "0"
    return whole, frac


def toGole(value):
    whole, frac = _pad(value)
    return whole + ("." + frac if frac else "")


def golePairs(value):
    whole, frac = _pad(value)
    digits = whole + frac
    return [digits[i:i + 2] for i in range(0, len(digits), 2)]


def goleCount(value):
    return len(golePairs(value))


def fromGole(text):
    """Read one Gole number (padded digits, optional '.') back as a number, or NaN if it is not one number."""
    s = str(text).strip().replace(" ", "")
    if not _PLAIN.match(s):
        return float('nan')
    whole, _, frac = s.partition(".")
    if len(whole) % 2 or len(frac) % 2:
        return float('nan')  # not valid Gole text; gole-core's behaviour here is unspecified (assumption A5)
    return float(s) if "." in s else int(s)
