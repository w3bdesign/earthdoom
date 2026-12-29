import React from "react";
import { render } from "@testing-library/react";
import BarChart from "../../components/features/Resources/BarGraph";
import type { ChartData } from "../../components/features/Resources/BarGraph";

// Mock chart.js and react-chartjs-2 since they use canvas
vi.mock("react-chartjs-2", () => ({
  Bar: ({
    data,
    options,
    ...rest
  }: {
    data: unknown;
    options: unknown;
    [key: string]: unknown;
  }) => (
    <div
      {...rest}
      data-testid="bar-chart"
      data-data={JSON.stringify(data)}
      data-options={JSON.stringify(options)}
    >
      Mock Bar Chart
    </div>
  ),
}));

vi.mock("chart.js", () => ({
  Chart: {
    register: vi.fn(),
  },
  registerables: [],
}));

describe("BarChart", () => {
  const mockChartData: ChartData = {
    labels: ["Titanium", "Credits", "Energy"],
    datasets: [
      {
        label: "Income",
        data: [600, 200, 225],
        backgroundColor: ["rgba(59, 113, 202, 1)"],
        borderColor: ["rgba(255,255,255,1)"],
        borderWidth: 2,
      },
    ],
  };

  it("shows 0 for a resource without a number", () => {
    const { getByRole } = render(
      <BarChart chartData={{ ...mockChartData, datasets: [] }} />,
    );
    expect(getByRole("row", { name: "Titanium 0" })).toBeInTheDocument();
  });

  it("renders the bar chart component", () => {
    const { getByTestId } = render(<BarChart chartData={mockChartData} />);
    expect(getByTestId("bar-chart")).toBeInTheDocument();
  });

  it("lists the values for screen readers", () => {
    const { getByRole } = render(<BarChart chartData={mockChartData} />);
    const table = getByRole("table", { name: "Income per tick" });
    expect(table).toHaveTextContent("Titanium600Credits200Energy225");
  });

  it("does not animate under reduced motion", () => {
    vi.mocked(window.matchMedia).mockReturnValueOnce({
      matches: true,
    } as MediaQueryList);
    const { getByTestId } = render(<BarChart chartData={mockChartData} />);
    expect(getByTestId("bar-chart").dataset.options).toContain(
      '"animation":false',
    );
  });

  it("passes data to the Bar component", () => {
    const { getByTestId } = render(<BarChart chartData={mockChartData} />);
    const chart = getByTestId("bar-chart");
    const passedData = JSON.parse(
      chart.getAttribute("data-data") || "{}",
    ) as ChartData;
    expect(passedData.labels).toEqual(["Titanium", "Credits", "Energy"]);
    expect(passedData.datasets[0]?.data).toEqual([600, 200, 225]);
  });

  it('keeps the "Income" title in options but hides it (the panel heading shows it)', () => {
    const { getByTestId } = render(<BarChart chartData={mockChartData} />);
    const chart = getByTestId("bar-chart");
    const passedOptions = JSON.parse(
      chart.getAttribute("data-options") || "{}",
    ) as {
      plugins: { title: { text: string; display: boolean } };
      responsive: boolean;
    };
    expect(passedOptions.plugins.title.text).toBe("Income");
    expect(passedOptions.plugins.title.display).toBe(false);
  });

  it("labels the chart for screen readers", () => {
    const { getByRole } = render(<BarChart chartData={mockChartData} />);
    expect(
      getByRole("img", { name: "Income per tick by resource" }),
    ).toBeInTheDocument();
  });

  it("sets responsive to true in options", () => {
    const { getByTestId } = render(<BarChart chartData={mockChartData} />);
    const chart = getByTestId("bar-chart");
    const passedOptions = JSON.parse(
      chart.getAttribute("data-options") || "{}",
    ) as {
      responsive: boolean;
    };
    expect(passedOptions.responsive).toBe(true);
  });

  it("renders with different chart data", () => {
    const customData: ChartData = {
      labels: ["A", "B"],
      datasets: [
        {
          label: "Test",
          data: [100, 200],
          backgroundColor: ["blue"],
          borderColor: ["white"],
          borderWidth: 1,
        },
      ],
    };
    const { getByTestId } = render(<BarChart chartData={customData} />);
    const chart = getByTestId("bar-chart");
    const passedData = JSON.parse(
      chart.getAttribute("data-data") || "{}",
    ) as ChartData;
    expect(passedData.labels).toEqual(["A", "B"]);
  });
});
