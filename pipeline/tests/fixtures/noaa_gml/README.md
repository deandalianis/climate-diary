# NOAA GML test fixtures

The two annual-mean CO2 files of the NOAA Global Monitoring Laboratory (GML), copied byte
for byte from `https://gml.noaa.gov/webdata/ccgg/trends/co2/` on 2026-12-03, both last
modified by NOAA on 2026-11-19. How they are read is in
[`docs/design/atmospheric-co2.md`](../../../../docs/design/atmospheric-co2.md).

| File | Series | Years | Size | SHA-256 |
|---|---|---|---|---|
| `co2_annmean_gl.csv` | Global marine-surface mean | 1979–2025 | 2,513 B | `2ede4877d0ab52549aaf60796d26a731a734ed6a66cfe23822757c85f1fa3487` |
| `co2_annmean_mlo.csv` | Mauna Loa | 1959–2025 | 3,134 B | `5df206a964928180284f38d0111f35899f016ee00b0a7d945a71659f663b5bdb` |

Credit: NOAA Global Monitoring Laboratory, Boulder, Colorado, USA; for Mauna Loa also the
Scripps Institution of Oceanography, whose C. David Keeling measured March 1958 to April
1974. Global series: Lan, Tans & Thoning, doi:10.15138/9N0H-ZH07. The data are in the
public domain ([disclaimer](https://gml.noaa.gov/about/disclaimer.html)); each file's own
header asks for the citation.

Tests that need broken files build them in the test, so a fixture never claims to be real
data when it is not.
