import sys

from build.cli import rows

sys.path.insert(0, "agent")
import truth  # the benchmark's ground truth: a plain Python walk over data/crawl.jsonl, no Relate


def test_the_graph_count_equals_an_independent_walk_for_every_site():
    graph = {r["seed"]: r["lookups"] for r in rows("site_lookups")}
    assert len(graph) > 3000
    assert graph == {seed: truth.cost(seed) for seed in graph}
