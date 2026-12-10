PYTHON ?= python3
PY := .venv/bin/python
RELATE_VERSION := 1.6
export PATH := $(HOME)/.local/bin:$(PATH)
export RELATE_TELEMETRY := 0

.PHONY: setup crawl recrawl drift build test query whatif

setup:
	$(PYTHON) -m venv .venv
	$(PY) -m pip install -q -r requirements.txt
	command -v relate >/dev/null || curl -sSfL https://relatedb.ai/install.sh | bash
	@relate --version | grep -q "v$(RELATE_VERSION)\." || echo "built and tested with relate $(RELATE_VERSION), found: $$(relate --version | head -1)"

# Needs the network: Tranco plus about 9000 DNS queries over TCP to 1.1.1.1 and 8.8.8.8.
crawl:
	$(PY) -m crawler.crawl

# A later read of the same Tranco list, kept apart from the canonical crawl; `make drift` compares them.
recrawl:
	$(PY) -m crawler.crawl data/drift/$$(date -u +%Y-%m-%dT%H%MZ) $$($(PY) -c "import json; print(json.load(open('data/crawl_meta.json'))['tranco_list_id'])")

drift:
	$(PY) -m build.drift

# Offline, from the committed data/crawl.jsonl.
build:
	$(PY) -m build.build_store
	$(PY) -m build.golden
	$(PY) -m build.findings

test:
	$(PY) -m pytest -q tests agent/test_hook.py

# make query Q=lookups NAME=github.com
# make query Q=paths SEED=github.com NAME=ab.sendgrid.net
query:
	relate --database store/zonefall.rl --read-only --mode table --max-rows 0 \
		$(if $(NAME),--param 'name="$(NAME)"') $(if $(SEED),--param 'seed="$(SEED)"') $(if $(DEPTH),--param 'depth=$(DEPTH)') \
		"$$(cat queries/$(Q).cypher)"

# make whatif VENDOR=sendgrid.net
whatif:
	$(PY) -m build.whatif $(VENDOR)
