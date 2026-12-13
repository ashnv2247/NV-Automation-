"use client";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { AgGridReact } from "ag-grid-react";
import { AllCommunityModule, ColDef, ModuleRegistry, RowClickedEvent } from "ag-grid-community";
import { useThemeStore } from "@/components/providers/app-providers";

ModuleRegistry.registerModules([AllCommunityModule]);

export function OpsGrid<T extends object>({ rows, columns, height = 460, onRowClicked, quickFilterText }: {
  rows: T[];
  columns: ColDef<T>[];
  height?: number;
  onRowClicked?: (event: RowClickedEvent<T>) => void;
  quickFilterText?: string;
}) {
  const dark = useThemeStore(state => state.dark);
  return <div className={`nv-data-grid ag-theme-quartz${dark ? "-dark" : ""} w-full overflow-hidden rounded-2xl border`} style={{ height }}>
    <AgGridReact<T>
      theme="legacy"
      rowData={rows}
      columnDefs={columns}
      defaultColDef={{ sortable: true, filter: true, resizable: true, minWidth: 120 }}
      rowHeight={54}
      headerHeight={48}
      quickFilterText={quickFilterText}
      enableCellTextSelection
      overlayNoRowsTemplate="<span class='nv-empty-grid'>No records to display</span>"
      animateRows
      onRowClicked={onRowClicked}
    />
  </div>;
}
