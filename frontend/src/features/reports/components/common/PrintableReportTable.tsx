import React from 'react';

type PrintableTableAlign = 'left' | 'center' | 'right';

export interface PrintableReportTableColumn<Row> {
  key: string;
  label: string;
  align?: PrintableTableAlign;
  render: (row: Row) => React.ReactNode;
  /** Ancho fijo (ej. 6.5rem, 72px) */
  width?: string;
  headerClassName?: string;
  cellClassName?: string;
}

interface PrintableReportTableProps<Row> {
  title: string;
  subtitle?: string;
  columns: PrintableReportTableColumn<Row>[];
  rows: Row[];
  emptyMessage?: string;
  showContainerBorder?: boolean;
  /** Tabla tipo grilla con borde en todas las celdas */
  borderedGrid?: boolean;
  /** Tipografía más compacta */
  compact?: boolean;
}

function getPrintableTableAlignClass(align: PrintableTableAlign = 'left'): string {
  if (align === 'center') {
    return 'text-center';
  }

  if (align === 'right') {
    return 'text-right';
  }

  return 'text-left';
}

function PrintableReportTable<Row>({
  title,
  subtitle,
  columns,
  rows,
  emptyMessage = 'Sin registros para mostrar.',
  showContainerBorder = true,
  borderedGrid = false,
  compact = false,
}: PrintableReportTableProps<Row>) {
  const containerBorderClass = showContainerBorder ? 'border border-neutral-200' : '';
  const titleClass = compact
    ? 'text-sm font-semibold text-neutral-900 print:text-[10px] print:font-bold'
    : 'text-base font-semibold text-neutral-900 print:text-[12px] print:font-bold';
  const subtitleClass = compact
    ? 'mt-0.5 text-xs text-neutral-600 print:text-[8px] print:mt-0 print:text-neutral-700'
    : 'mt-1 text-sm text-neutral-600 print:text-[9px] print:mt-0 print:text-neutral-700';
  const tableClass = compact
    ? 'min-w-full border-collapse text-[11px] leading-tight print:text-[7px]'
    : 'min-w-full border-collapse text-sm print:text-[8px]';
  const headerCellClass = borderedGrid
    ? 'border border-neutral-300 bg-neutral-100 px-1.5 py-1 font-semibold text-neutral-700 print:border-gray-400 print:bg-gray-100 print:px-1 print:py-0.5'
    : 'border-b border-neutral-200 px-1 py-1 font-semibold print:px-0 print:py-0 print:border-b-gray-300';
  const headerRowClass = borderedGrid
    ? 'text-[10px] uppercase tracking-wide print:text-[7px] print:font-bold'
    : 'bg-neutral-100 text-[11px] uppercase tracking-wide text-neutral-700 print:bg-gray-100 print:text-[7px] print:font-bold';
  const bodyCellClass = borderedGrid
    ? 'border border-neutral-300 px-1.5 py-1 text-neutral-800 print:border-gray-400 print:px-1 print:py-0.5 print:leading-tight'
    : 'px-1 py-1 text-neutral-800 print:px-0 print:py-0 print:text-neutral-900 print:leading-tight';
  const bodyRowClass = borderedGrid
    ? 'align-top'
    : 'border-b border-neutral-100 align-top last:border-b-0 print:border-b-gray-200';

  return (
    <section
      className={`overflow-hidden rounded-xl ${containerBorderClass} bg-white print:break-inside-avoid print:rounded-none print:border-none print:bg-transparent`}
    >
      <div className="border-b border-neutral-200 px-2 py-1 print:px-0 print:py-0">
        <h3 className={titleClass}>{title}</h3>
        {subtitle ? <p className={subtitleClass}>{subtitle}</p> : null}
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <table
          className={`${tableClass} ${borderedGrid ? 'border border-neutral-300 print:border-gray-400' : ''} ${columns.some((column) => column.width) ? 'table-fixed w-full' : ''}`}
        >
          {columns.some((column) => column.width) ? (
            <colgroup>
              {columns.map((column) => (
                <col key={column.key} style={column.width ? { width: column.width } : undefined} />
              ))}
            </colgroup>
          ) : null}
          <thead>
            <tr className={headerRowClass}>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={`${headerCellClass} ${getPrintableTableAlignClass(column.align)} ${column.headerClassName ?? ''}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? (
              rows.map((row, index) => (
                <tr key={index} className={bodyRowClass}>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`${bodyCellClass} ${getPrintableTableAlignClass(column.align)} ${column.cellClassName ?? ''}`}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className={`${bodyCellClass} py-3 text-center text-neutral-500 print:py-1 print:text-[7px] print:text-neutral-600`}
                >
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default PrintableReportTable;
