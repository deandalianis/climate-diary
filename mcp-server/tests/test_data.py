"""The data layer: versions, checksums, the copy, and what happens without the site."""

import asyncio
import json

import pytest
from conftest import run

from climate_diary_mcp import data, tools
from climate_diary_mcp.data import INDEX_PATH, NoData

NEXT = "2000.02.01"


def greece(store):
    return run(store, tools.get_yearly_series, "GRC", first_year=2024)


def set_files(site):
    return [p for p in site.paths() if "/set/" in p]


def test_the_first_answer_downloads_only_what_it_needs(site, store, tmp_path):
    answer = greece(store)
    assert answer["data"] == {"version": "2000.01.01", "release": answer["data"]["release"]}
    assert sorted(p.split("/set/")[1] for p in set_files(site)) == [
        "countries.json",
        "measurements.json",
        "regions.json",
        "series/GRC.json",
    ]
    assert (tmp_path / "cache" / "2000.01.01" / "set" / "series" / "GRC.json").is_file()
    assert all(r.method == "GET" and r.url.host == "climatediary.org" for r in site.requests)
    assert site.requests[0].headers["user-agent"].startswith("climate-diary-mcp/")


def test_the_index_is_asked_for_once_an_hour_and_read_again_only_when_changed(site, store):
    greece(store)
    greece(store)
    assert site.paths().count(INDEX_PATH) == 1
    site.now += data.CHECK_AGAIN_AFTER
    site.requests.clear()
    greece(store)
    assert site.paths() == [INDEX_PATH]
    assert site.requests[0].headers["if-none-match"]


def test_the_copy_is_used_by_a_later_start(site, tmp_path):
    greece(site.store(tmp_path))
    site.requests.clear()
    greece(site.store(tmp_path))
    assert site.paths() == [INDEX_PATH]
    assert site.requests[0].headers["if-none-match"]


def test_a_new_version_replaces_the_old_and_two_are_kept(site, store, tmp_path):
    other = tmp_path / "cache" / "not-a-version"
    other.mkdir(parents=True)
    for version in (None, NEXT, "2000.03.01"):
        if version:
            site.publish(version)
            site.now += data.CHECK_AGAIN_AFTER
        assert greece(store)["data"]["version"] == (version or "2000.01.01")
    assert sorted(p.name for p in (tmp_path / "cache").iterdir()) == [
        NEXT,
        "2000.03.01",
        "not-a-version",
    ]


def test_a_deploy_between_the_index_and_a_file_starts_over(site, store):
    greece(store)
    site.publish(NEXT)
    answer = run(store, tools.get_trends, "ISL")
    assert answer["data"]["version"] == NEXT
    assert "note" not in answer["data"]


def test_a_file_that_is_missing_from_the_site_is_a_clear_error(site, store):
    del site.files[site.index["base"] + "series/GRC.json"]
    with pytest.raises(NoData, match="Could not download"):
        greece(store)


@pytest.mark.parametrize("wrong", [b"{}", b"x" * 100_000])
def test_a_download_with_a_wrong_checksum_or_size_is_not_used(site, store, tmp_path, wrong):
    site.files[site.index["base"] + "series/GRC.json"] = wrong
    with pytest.raises(NoData, match="damaged"):
        greece(store)
    assert not (tmp_path / "cache" / "2000.01.01" / "set" / "series" / "GRC.json").exists()


def test_a_damaged_copy_is_downloaded_again(site, store, tmp_path):
    first = greece(store)
    kept = tmp_path / "cache" / "2000.01.01" / "set" / "series" / "GRC.json"
    kept.write_bytes(b"{}")
    assert greece(store) == first
    assert kept.stat().st_size > 2


def test_without_a_network_the_copy_answers_and_says_so(site, tmp_path):
    first = greece(site.store(tmp_path))
    site.offline = True
    answer = greece(site.store(tmp_path))
    assert answer["rows"] == first["rows"]
    note = answer["data"]["note"]
    assert "Could not reach" in note and "2000.01.01" in note


def test_after_a_failure_the_site_is_left_alone_for_a_minute(site, tmp_path):
    greece(site.store(tmp_path))
    site.offline = True
    store = site.store(tmp_path)
    greece(store)
    site.requests.clear()
    greece(store)
    assert site.requests == []
    site.offline = False
    site.now += data.RETRY_AFTER
    assert "note" not in greece(store)["data"]


def test_without_a_network_and_without_a_copy_the_error_says_so(site, store):
    site.offline = True
    with pytest.raises(NoData, match="has not been read on this computer before"):
        greece(store)


def test_offline_an_older_version_answers_when_the_newest_lacks_a_file(site, store):
    run(store, tools.get_yearly_series, "ISL")
    site.publish(NEXT)
    site.now += data.CHECK_AGAIN_AFTER
    greece(store)
    site.offline = True
    site.now += data.CHECK_AGAIN_AFTER
    assert greece(store)["data"]["version"] == NEXT
    answer = run(store, tools.get_yearly_series, "ISL")
    assert answer["data"]["version"] == "2000.01.01"
    assert "2000.01.01" in answer["data"]["note"]


def test_when_a_newer_file_cannot_be_downloaded_the_older_version_answers(site, store):
    greece(store)
    site.publish(NEXT)
    site.now += data.CHECK_AGAIN_AFTER
    site.files[site.index["base"] + "series/GRC.json"] = b"{}"
    answer = greece(store)
    assert answer["data"]["version"] == "2000.01.01"
    assert "could not be downloaded" in answer["data"]["note"]


@pytest.mark.parametrize("field", ["format", "schema_version"])
def test_an_index_that_needs_a_newer_server(site, tmp_path, field):
    greece(site.store(tmp_path / "old"))
    index = site.index
    index[field] = 2
    site.index = index
    with pytest.raises(NoData, match="needs a newer version"):
        greece(site.store(tmp_path / "new"))
    answer = greece(site.store(tmp_path / "old"))
    assert answer["data"]["version"] == "2000.01.01"
    assert "update it" in answer["data"]["note"]


@pytest.mark.parametrize(
    "broken", [b"not json", b"[]", b'{"format": 1, "schema_version": 1}', b"[" * 100_000]
)
def test_a_broken_index_is_a_failed_download(site, store, broken):
    site.files[INDEX_PATH] = broken
    with pytest.raises(NoData, match="Could not download"):
        greece(store)


@pytest.mark.parametrize("version", ["../../escape", "2000.01.01/..", "latest"])
def test_an_index_cannot_name_a_folder_outside_the_copy(site, store, tmp_path, version):
    index = site.index
    index["data_version"], index["base"] = version, f"/files/{version}/set/"
    site.index = index
    with pytest.raises(NoData):
        greece(store)
    assert list(tmp_path.iterdir()) == []


def test_a_redirect_to_another_host_is_not_followed(site, store):
    site.redirect = "https://example.org"
    with pytest.raises(NoData):
        greece(store)
    assert {r.url.host for r in site.requests} == {"climatediary.org"}


def test_two_processes_can_write_the_same_copy(site, tmp_path):
    stores = [site.store(tmp_path), site.store(tmp_path)]

    async def both():
        ask = lambda store: store.run(lambda f: tools.get_yearly_series(f, "GRC"))  # noqa: E731
        return await asyncio.gather(*(ask(s) for s in stores * 3))

    answers = asyncio.run(both())
    assert all(a == answers[0] for a in answers)
    assert not list(tmp_path.rglob("*.tmp"))


def test_a_copy_that_cannot_be_written_does_not_stop_the_answer(site, tmp_path):
    blocked = tmp_path / "file"
    blocked.write_text("in the way")
    assert greece(site.store(blocked))["rows"]


def test_another_site_has_a_copy_of_its_own(tmp_path, monkeypatch):
    monkeypatch.setenv("CLIMATE_DIARY_CACHE_DIR", str(tmp_path))
    monkeypatch.delenv("CLIMATE_DIARY_SITE", raising=False)
    assert data.Store().cache == tmp_path
    monkeypatch.setenv("CLIMATE_DIARY_SITE", "https://preview.example/")
    other = data.Store()
    assert other.site == "https://preview.example"
    assert other.cache.parent == tmp_path / "sites"


def test_fields_the_server_does_not_know_are_ignored(site, store):
    index = site.index
    index["new_field"] = True
    index["sources"][0]["another"] = 1
    site.index = index
    series = site.read("series/GRC.json")
    series["measurements"]["temperature.mean"]["new"] = [1]
    series["measurements"]["temperature.mean"]["trends"][0]["new"] = 1
    site.replace("series/GRC.json", series)
    assert json.dumps(run(store, tools.get_trends, "GRC"))


def test_a_refusal_from_the_copy_says_it_is_from_the_copy(site, tmp_path):
    greece(site.store(tmp_path))
    site.offline = True
    with pytest.raises(tools.ToolFailure, match="Unknown place.*Could not reach"):
        run(site.store(tmp_path), tools.get_trends, "Narnia")


def test_a_proxy_the_client_cannot_use_still_answers_from_the_copy(site, tmp_path, monkeypatch):
    greece(site.store(tmp_path))
    store = site.store(tmp_path)

    def broken():
        raise ValueError("unsupported proxy")

    monkeypatch.setattr(store, "_client", broken)
    assert "Could not reach" in greece(store)["data"]["note"]


def test_a_damaged_etag_does_not_stop_the_answer(site, tmp_path):
    greece(site.store(tmp_path))
    (tmp_path / "2000.01.01" / "etag").write_bytes(b"\xff\xfe")
    assert greece(site.store(tmp_path))["rows"]
