# Boundary fixture

`places.geojson` is the boundary file `climate-diary assign` writes (Natural Earth 5.1.1,
public domain, with the blank areas filled), cut down to small boxes around the places
`test_assign_places.py` uses. `make_places.py` lists the boxes and makes it again:

```sh
uv run climate-diary assign
uv run python tests/fixtures/boundaries/make_places.py data/out/boundaries.geojson
```
