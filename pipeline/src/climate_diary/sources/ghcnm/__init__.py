"""NOAA NCEI GHCN-Monthly version 4, adjusted (QCF) mean temperature.

See docs/design/ghcnm.md.
"""

SOURCE = "ghcnm"
ARCHIVE_URL = "https://www.ncei.noaa.gov/pub/data/ghcn/v4/ghcnm.tavg.latest.qcf.tar.gz"
LICENCE = (
    "No licence stated by NCEI, which asks for a citation and gives no warranty "
    "(https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc:C00950, "
    "read 2026-12-03)"
)
CITATION = (
    "Menne, Matthew J.; Gleason, Byron E.; Lawrimore, Jay; Rennie, Jared; Williams, "
    "Claude N. (2017): Global Historical Climatology Network - Monthly Temperature, mean "
    "temperature, adjusted (QCF), version {version}. NOAA National Centers for "
    "Environmental Information. doi:10.7289/V5XW4GTH. Accessed {accessed}."
)
