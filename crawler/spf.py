"""SPF record parsing, just enough of RFC 7208 to count DNS lookups."""

import re

LOOKUP_MECHANISMS = {"a", "mx", "exists", "ptr"}
MODIFIER = re.compile(r"^([a-z][a-z0-9_.-]*)=(.*)$", re.IGNORECASE)


def spf_records(txts):
    """The TXT strings that are SPF records (RFC 7208 4.5: 'v=spf1' then a space or the end)."""
    return [t for t in txts if t.lower() == "v=spf1" or t.lower().startswith("v=spf1 ")]


def target(domain_spec):
    return domain_spec.lower().rstrip(".")


def parse(record):
    """Return {'includes': [(pos, name)], 'redirect': name|None, 'own_pos': [pos], 'all': str}.

    pos is the 0-based index of the term after 'v=spf1'; own_pos lists the a, mx, exists and ptr terms.
    """
    includes, redirect, own_pos, all_q = [], None, [], ""
    for pos, term in enumerate(record.split()[1:]):
        modifier = MODIFIER.match(term)
        if modifier:
            if modifier.group(1).lower() == "redirect":
                redirect = target(modifier.group(2))
            continue
        qualifier = term[0] if term[0] in "+-~?" else ""
        name, _, rest = term[len(qualifier):].partition(":")
        name = name.split("/")[0].lower()
        if name == "include" and rest:
            includes.append((pos, target(rest)))
        elif name in LOOKUP_MECHANISMS:
            own_pos.append(pos)
        elif name == "all":
            # RFC 7208 5.1 and 6.1: nothing after `all` is tested, and it makes redirect a no-op.
            all_q, redirect = qualifier or "+", None
            break
    return {"includes": includes, "redirect": redirect, "own_pos": own_pos, "all": all_q}


def is_macro(name):
    return "%" in name
