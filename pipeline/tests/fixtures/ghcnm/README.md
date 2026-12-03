# GHCN-Monthly test fixtures

Lines copied byte for byte from the two files of NOAA NCEI's
`ghcnm.tavg.latest.qcf.tar.gz`, version 4.0.1.20261202 (archive SHA-256
`c9a8af30ca48737362db06691b74bede63dd98d34db788db1f81521da73272d7`, fetched on
2026-12-03). The files and the rules are described in
[`docs/design/ghcnm.md`](../../../../docs/design/ghcnm.md). Tests build the archive from
them.

Source: Menne, Matthew J.; Gleason, Byron E.; Lawrimore, Jay; Rennie, Jared; Williams,
Claude N. (2017): Global Historical Climatology Network - Monthly Temperature, mean
temperature, adjusted (QCF), version 4.0.1.20261202. NOAA National Centers for
Environmental Information. https://doi.org/10.7289/V5XW4GTH. Accessed 2026-12-03.

All stations are in the United States and every monthly value comes from a US government
source (GHCN-M source flags `0`, US Cooperative Summary of the Day, and `R`, NOAA's
reference networks).

| Station | Name | Station-years (complete) | Covers |
|---|---|---|---|
| `USC00011069` | Brantley, Alabama | 27 (19), 1956–1982 | Months removed by quality control (`Q`) and by the homogenisation (`X`); incomplete years |
| `USC00011288` | Calera, Alabama | 30 (13), 1955–1984 | Many removed months, years with no value at all |
| `USC00029653` | Yuma Date Orchard, Arizona | 25 (16) | Elevation `9999.0` (missing) |
| `USW00027516` | Barrow, Alaska | 25 (20), 2002–2026 | The `*` after the name; the partial current year |
| `USS0019H05S` | Sheldon, Nevada | none | A station in the list without data |

`data.dat` and `inventory.inv` hold only these stations' lines. Cases the real file does
not have (a damaged line, an unknown flag, a present value with a quality flag) are built
in the tests from these lines.
