# make -C agent bench               every task, both arms, then the score table (about an hour)
# make -C agent task ID=a03 ARM=graph   one task, one arm (ARM=both for both)
# make -C agent truth               recompute tasks.jsonl from data/crawl.jsonl, no Relate

.PHONY: bench task score truth

bench:
	cd .. && python3 agent/bench.py && python3 agent/score.py

task:
	cd .. && python3 agent/bench.py $(or $(ARM),both) $(ID) && python3 agent/score.py

score:
	cd .. && python3 agent/score.py

truth:
	cd .. && python3 agent/truth.py
