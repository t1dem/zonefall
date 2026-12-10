from build.cli import rows
from build.whatif import digest, whatif


def test_whatif_rolls_back_and_agrees_with_the_read_only_query():
    before = digest()
    broken, _ = whatif("sendgrid.net")
    assert digest() == before
    assert broken and broken == {r["seed"]: r["after"] for r in rows("breaks_if_plus_one", name="sendgrid.net")}
