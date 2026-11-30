# Quantity parser

The parser only recognizes leading scalar quantities with a narrow, reviewed unit vocabulary. It preserves the exact original line and remainder. Ranges, unknown units, and free-form quantities remain unparsed. It does not convert units, infer package sizes, scale recipe portions, or aggregate totals. This is a conservative prototype tested with synthetic examples—not a claim that the Lenta corpus is covered.
