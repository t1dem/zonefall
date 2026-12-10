# make -C agent bench                    every task of both rounds, every arm, then the score tables
# make -C agent task ID=r08 ARM=hint     one task, one arm (ARM=all for every arm of its round)
# make -C agent score                    rescore the saved transcripts, write results.json
# make -C agent truth                    recompute round 1 tasks.jsonl from data/crawl.jsonl, no Relate
# make -C agent tickets                  reread the round 2 trees live with dig, rewrite tickets.jsonl

.PHONY: bench task score truth tickets

bench:
	cd .. && python3 agent/bench.py && python3 agent/score.py

task:
	cd .. && python3 agent/bench.py $(or $(ARM),all) $(ID) && python3 agent/score.py

score:
	cd .. && python3 agent/score.py

truth:
	cd .. && python3 agent/truth.py

tickets:
	cd .. && python3 agent/truth.py tickets
