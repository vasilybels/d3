import * as d3 from "npm:d3";
import { createChartTooltip, moveChartTooltip, showChartTooltip } from "./chartTooltip.js";

export default function renderTopStations(data, year) {
    const width = 928;
    const height = 520;
    const availableYears = [...new Set(data.map(d => Number(d.year)))].filter(Number.isFinite).sort();
    const requestedYear = Number(year);
    const selectedYear = Number.isFinite(requestedYear) ? requestedYear : availableYears[0];
    const subset = data.filter(d => Number(d.year) === selectedYear);
    const panelWidth = width / 2;
    const svg = d3.create("svg").attr("viewBox", [0, 0, width, height])
        .attr("style", "width: 100%; height: auto; font: 10px sans-serif;");
    const tooltip = createChartTooltip("top-stations-tooltip");
    [
        {key: "BROOKLYN_ORIGIN", label: "BROOKLYN ORIGINS"},
        {key: "MANHATTAN_DESTINATION", label: "MANHATTAN DESTINATIONS"}
    ].forEach(({key, label}, panel) => {
        const margin = {top: 45, right: 15, bottom: 35, left: 175};
        const values = subset
            .filter(d => String(d.station_type).toUpperCase() === key)
            .sort((a, b) => +b.rides - +a.rides);
        const x = d3.scaleLinear()
            .domain([0, d3.max(values, d => +d.rides) || 1])
            .range([margin.left, panelWidth - margin.right])
            .nice();
        const names = values.map(d => d.station_name);
        const y = d3.scaleBand(names, [margin.top, height - margin.bottom]).padding(0.2);
        const group = svg.append("g").attr("transform", `translate(${panel * panelWidth},0)`);
        group.append("text").attr("x", panelWidth / 2).attr("y", 20)
            .attr("text-anchor", "middle").attr("font-weight", "bold").text(label);
        group.append("g").attr("transform", `translate(0,${height - margin.bottom})`).call(d3.axisBottom(x).ticks(4));
        group.append("g").attr("transform", `translate(0,0)`)
            .call(d3.axisLeft(y).tickFormat(d => d).tickSize(0))
            .call(g => g.select(".domain").remove());
        group.append("g").selectAll("rect").data(values).join("rect")
            .attr("x", x(0)).attr("y", d => y(d.station_name)).attr("width", d => x(+d.rides) - x(0))
            .attr("height", y.bandwidth()).attr("fill", key === "BROOKLYN_ORIGIN" ? "#2563eb" : "#f97316")
            .on("mouseenter", (event, d) => showChartTooltip(
                tooltip, event, `<span class="tooltip-name">${d.station_name}</span>
                    <br><span class="tooltip-count">${d3.format(",")(+d.rides)} rides</span>
                    <br><span class="tooltip-count">${d.latitude}, ${d.longitude}</span>`
            ))
            .on("mousemove", event => moveChartTooltip(tooltip, event))
            .on("mouseleave", () => tooltip.style("opacity", 0));
        if (values.length === 0) {
            group.append("text").attr("x", panelWidth / 2).attr("y", height / 2)
                .attr("text-anchor", "middle").text(`No ${label.toLowerCase()} data for ${selectedYear}`);
        }
    });
    return svg.node();
}
