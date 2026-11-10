import * as d3 from "npm:d3";
import { createChartTooltip, moveChartTooltip, showChartTooltip } from "./chartTooltip.js";

export default function renderRidesByHour(data) {
    const width = 928;
    const height = 320;
    const margin = {top: 20, right: 30, bottom: 45, left: 70};
    const years = [...new Set(data.map(d => +d.year))];
    const x = d3.scaleLinear().domain([0, 23]).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain([0, d3.max(data, d => +d.rides)]).nice()
        .range([height - margin.bottom, margin.top]);
    const color = d3.scaleOrdinal(years, d3.schemeTableau10);
    const line = d3.line().x(d => x(+d.hour)).y(d => y(+d.rides));
    const svg = d3.create("svg").attr("viewBox", [0, 0, width, height])
        .attr("style", "width: 100%; height: auto; font: 10px sans-serif;");
    const tooltip = createChartTooltip("rides-by-hour-tooltip");

    svg.append("g").attr("transform", `translate(0,${height - margin.bottom})`)
        .call(d3.axisBottom(x).tickValues(d3.range(24)).tickFormat(d3.format("d")).tickSize(4))
        .call(g => g.select(".domain").remove());
    svg.append("g").attr("transform", `translate(${margin.left},0)`)
        .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(",")).tickSize(4))
        .call(g => g.select(".domain").remove());

    for (const year of years) {
        const values = data.filter(d => d.year === year);
        svg.append("path").datum(values).attr("fill", "none")
            .attr("stroke", color(year)).attr("stroke-width", 2).attr("d", line);
        svg.append("g").selectAll("circle").data(values).join("circle")
            .attr("cx", d => x(+d.hour)).attr("cy", d => y(+d.rides)).attr("r", 3)
            .attr("fill", color(year))
            .on("mouseenter", (event, d) => showChartTooltip(
                tooltip, event, `<span class="tooltip-name">${year}, ${d.hour}:00</span>
                    <br><span class="tooltip-count">${d3.format(",")(+d.rides)} rides</span>`
            ))
            .on("mousemove", event => moveChartTooltip(tooltip, event))
            .on("mouseleave", () => tooltip.style("opacity", 0));
    }
    const legend = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    years.forEach((year, i) => {
        const item = legend.append("g").attr("transform", `translate(${i * 80},0)`);
        item.append("rect").attr("width", 10).attr("height", 10).attr("fill", color(year));
        item.append("text").attr("x", 15).attr("y", 9).text(year);
    });
    return svg.node();
}
