import * as d3 from "npm:d3";

export function createChartTooltip(className = "citibike-tooltip") {
    return d3.select(document.body).selectAll(`.${className}`)
        .data([null])
        .join("div")
        .attr("class", `tooltip ${className}`)
        .style("position", "fixed")
        .style("pointer-events", "none")
        .style("opacity", 0);
}

export function showChartTooltip(tooltip, event, html) {
    tooltip.style("opacity", 1)
        .html(html)
        .style("left", `${event.clientX + 15}px`)
        .style("top", `${event.clientY + 15}px`);
}

export function moveChartTooltip(tooltip, event) {
    tooltip.style("left", `${event.clientX + 15}px`)
        .style("top", `${event.clientY + 15}px`);
}
