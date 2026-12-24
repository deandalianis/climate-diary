"""The tools as MCP sees them: names, descriptions and hints (docs/design/mcp.md).

Nothing heavy is imported and nothing is requested until a tool is called, so that the
server starts well within the time an app gives it.
"""

import json
from collections.abc import Callable
from typing import Annotated, Literal

from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import CallToolResult, TextContent, ToolAnnotations
from pydantic import Field

from climate_diary_mcp import __version__, models, tools
from climate_diary_mcp.data import Files, NoData, Store

INSTRUCTIONS = """\
Climate Diary: yearly climate records per country, world region and the world, from published \
data (NOAA, ERA5 and others). Use these tools for past climate, trends, comparisons and \
climate-model projections of a country. They have no weather forecasts, and no daily, monthly \
or city data.
Places are ISO 3166-1 alpha-3 codes; use find_place when unsure.
Give numbers with their unit and years, and say that anomalies are against 1991–2020.
Do not work out trends or rankings from yearly rows: use get_trends, compare_places and \
rank_countries. Compare places only with compare_places.
Always name the source and the data version. When terms.commercial_use is false, say that the \
numbers are not for commercial use.
Projections are what models show under emission paths, not forecasts."""

PlaceName = Annotated[
    str, Field(description="ISO 3166-1 alpha-3 code (GRC), WLD, a region code, or exact name")
]
MeasurementId = Annotated[str, Field(description="Measurement ID as list_measurements gives it")]
Year = Annotated[int | None, Field(description="Leave out for the whole record")]

HINTS = ToolAnnotations(read_only_hint=True, open_world_hint=False)


def build_server(store: Store | None = None) -> MCPServer:
    store = store or Store()
    server = MCPServer(
        "climate-diary",
        title="Climate Diary",
        instructions=INSTRUCTIONS,
        website_url="https://climatediary.org",
        version=__version__,
        log_level="WARNING",
    )

    async def answer(model: type[models.Answer], tool: Callable[[Files], dict]) -> CallToolResult:
        try:
            result = await store.run(tool)
        except (tools.ToolFailure, NoData) as error:
            raise ToolError(str(error)) from None
        content = model.model_validate(result).model_dump(
            mode="json", by_alias=True, exclude_unset=True
        )
        text = json.dumps(content, ensure_ascii=False, separators=(",", ":"))
        return CallToolResult(
            content=[TextContent(type="text", text=text)], structured_content=content
        )

    def tool(title: str, description: str):
        return server.tool(title=title, description=description, annotations=HINTS)

    @tool("Find a place", "Find the code of a country or region by name.")
    async def find_place(
        query: Annotated[str, Field(description="A name or code, such as Greece")],
        limit: Annotated[int, Field(ge=1, le=20)] = 10,
    ) -> Annotated[CallToolResult, models.FindPlace]:
        return await answer(models.FindPlace, lambda f: tools.find_place(f, query, limit))

    @tool(
        "List measurements",
        "Which measurements there are (temperature, precipitation, CO2 and more), for all or for "
        "one place.",
    )
    async def list_measurements(
        place: PlaceName | None = None,
    ) -> Annotated[CallToolResult, models.ListMeasurements]:
        return await answer(models.ListMeasurements, lambda f: tools.list_measurements(f, place))

    @tool(
        "Yearly values",
        "The value of a measurement for one place, year by year, with the highest and lowest year.",
    )
    async def get_yearly_series(
        place: PlaceName,
        measurement: MeasurementId = tools.DEFAULT_MEASUREMENT,
        first_year: Year = None,
        last_year: Year = None,
    ) -> Annotated[CallToolResult, models.YearlySeries]:
        return await answer(
            models.YearlySeries,
            lambda f: tools.get_yearly_series(f, place, measurement, first_year, last_year),
        )

    @tool(
        "Trends and decades",
        "How fast a measurement has changed in one place: published trends, decades and 30-year "
        "normals.",
    )
    async def get_trends(
        place: PlaceName, measurement: MeasurementId = tools.DEFAULT_MEASUREMENT
    ) -> Annotated[CallToolResult, models.Trends]:
        return await answer(models.Trends, lambda f: tools.get_trends(f, place, measurement))

    @tool(
        "Compare places",
        "Compare 2 to 5 places: trends since 1971, published tests of the difference and, on "
        "request, yearly anomalies. The only way to compare places.",
    )
    async def compare_places(
        places: Annotated[list[str], Field(min_length=2, max_length=5)],
        measurement: MeasurementId = tools.DEFAULT_MEASUREMENT,
        include_years: bool = False,
        first_year: Year = None,
        last_year: Year = None,
    ) -> Annotated[CallToolResult, models.Comparison]:
        return await answer(
            models.Comparison,
            lambda f: tools.compare_places(
                f, places, measurement, include_years, first_year, last_year
            ),
        )

    @tool(
        "Rank countries",
        "Countries by how fast their mean temperature has risen since 1971, with how sure each "
        "place is.",
    )
    async def rank_countries(
        order: Literal["fastest", "slowest"] = "fastest",
        limit: Annotated[int, Field(ge=1, le=50)] = 10,
        region: Annotated[str | None, Field(description="Only countries of this region")] = None,
        place: Annotated[str | None, Field(description="Only this country's row")] = None,
    ) -> Annotated[CallToolResult, models.Ranking]:
        return await answer(
            models.Ranking, lambda f: tools.rank_countries(f, order, limit, region, place)
        )

    @tool(
        "Projections",
        "What climate models show for a country's mean temperature this century under emission "
        "paths. Not forecasts.",
    )
    async def get_projections(
        place: PlaceName,
        all_scenarios: Annotated[
            bool, Field(description="Also the very low and very high paths")
        ] = False,
        warming_levels: Annotated[
            bool, Field(description="Also the values at levels of global warming")
        ] = False,
    ) -> Annotated[CallToolResult, models.Projections]:
        return await answer(
            models.Projections,
            lambda f: tools.get_projections(f, place, all_scenarios, warming_levels),
        )

    @tool(
        "Sources and terms",
        "Where the data is from and on what terms it may be used: all sources, one source, or the "
        "source of one place's series.",
    )
    async def get_sources(
        source: Annotated[str | None, Field(description="A source ID")] = None,
        place: PlaceName | None = None,
        measurement: MeasurementId | None = None,
    ) -> Annotated[CallToolResult, models.Sources]:
        return await answer(
            models.Sources, lambda f: tools.get_sources(f, source, place, measurement)
        )

    return server
