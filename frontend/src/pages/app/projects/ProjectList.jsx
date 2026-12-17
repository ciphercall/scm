import React, { useMemo } from "react";
import Card from "@/components/ui/Card";
import Dropdown from "@/components/ui/Dropdown";
import { Menu } from "@headlessui/react";
import Icon from "@/components/ui/Icon";
import ProgressBar from "@/components/ui/ProgressBar";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useGlobalFilter, useSortBy, usePagination, useRowSelect,useTable } from "react-table";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { removeProject, setEditItem, toggleEditModal } from "./store";

const ProjectList = ({ projects }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();

  const COLUMNS = [
    {
      Header: "Project Name",
      accessor: "projectName", 
      Cell: (row) => (
        <div className="flex space-x-3 items-center text-left rtl:space-x-reverse">
          <div className="flex-none">
            <div className="h-10 w-10 rounded-full text-sm bg-[#E0EAFF] dark:bg-slate-700 flex flex-col items-center justify-center font-medium">
              {row?.cell?.value?.charAt(0)}
            </div>
          </div>
          <div className="flex-1 font-medium text-sm leading-4 whitespace-nowrap">
            {row?.cell?.value}
          </div>
        </div>
      ),
    },
    {
      Header: "Project Code",
      accessor: "projectCode",
    },
    {
      Header: "Start Date",
      accessor: "startDate",
    },
    {
      Header: "End Date",
      accessor: "endDate",
      Cell: (row) => <span>{row?.cell?.value || "Open Ended"}</span>
    },
    {
      Header: "Manager",
      accessor: "manager.employeeName",  
      Cell: (row) => <span className="text-sm">{row?.cell?.value || "N/A"}</span>
    },
    {
      Header: "Progress",
      accessor: "progress",
      Cell: (row) => (
        <span className="min-w-[150px] block">
          <ProgressBar value={row?.cell?.value || 0} className="bg-primary-500" />
          <span className="text-[10px] text-slate-500 mt-1 block">
            {row?.cell?.value || 0}% Completed
          </span>
        </span>
      ),
    },
    {
      Header: "action",
      accessor: "id",
      Cell: (row) => (
        <div>
          <Dropdown
            classMenuItems="right-0 w-[140px] top-[110%] "
            label={<Icon icon="heroicons-outline:dots-vertical" />}
          >
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <Menu.Item onClick={() => prefetchNavigate(`/projects/${row.cell.value}`, { source: "action-button" })}>
                <div className="hover:bg-slate-900 hover:text-white px-4 py-2 text-sm cursor-pointer flex space-x-2 items-center">
                  <Icon icon="heroicons-outline:eye" />
                  <span>View</span>
                </div>
              </Menu.Item>
              <Menu.Item onClick={() => {
                dispatch(setEditItem(row.row.original));
                dispatch(toggleEditModal(true));
              }}>
                <div className="hover:bg-slate-900 hover:text-white px-4 py-2 text-sm cursor-pointer flex space-x-2 items-center">
                  <Icon icon="heroicons:pencil-square" />
                  <span>Edit</span>
                </div>
              </Menu.Item>
              <Menu.Item onClick={() => dispatch(removeProject(row.cell.value))}>
                <div className="bg-danger-500 bg-opacity-20 text-danger-500 hover:bg-danger-500 hover:text-white px-4 py-2 text-sm cursor-pointer flex space-x-2 items-center">
                  <Icon icon="heroicons-outline:trash" />
                  <span>Delete</span>
                </div>
              </Menu.Item>
            </div>
          </Dropdown>
        </div>
      ),
    },
  ];


 

  const columns = useMemo(() => COLUMNS, []);
  const data = useMemo(() => projects, [projects]);

  const tableInstance = useTable(
    {
      columns,
      data,
    },

    useGlobalFilter,
    useSortBy,
    usePagination,
    useRowSelect
  );
  const {
    getTableProps,
    getTableBodyProps,
    headerGroups,
    footerGroups,
    page,
    nextPage,
    previousPage,
    canNextPage,
    canPreviousPage,
    pageOptions,
    state,
    gotoPage,
    pageCount,
    setPageSize,
    setGlobalFilter,
    prepareRow,
  } = tableInstance;

  const { globalFilter, pageIndex, pageSize } = state;
  return (
    <>
      <Card noborder>
        <div className="md:flex justify-between items-center mb-6">
          <h4 className="card-title">Project List</h4>
        </div>
        <div className="overflow-x-auto -mx-6">
          <div className="inline-block min-w-full align-middle">
            <div className="overflow-hidden ">
              <table
                className="min-w-full divide-y divide-slate-100 table-fixed dark:divide-slate-700"
                {...getTableProps}
              >
                <thead className=" bg-slate-100 dark:bg-slate-700">
                  {headerGroups.map((headerGroup) => (
                    <tr {...headerGroup.getHeaderGroupProps()}>
                      {headerGroup.headers.map((column) => (
                        <th
                          {...column.getHeaderProps(
                            column.getSortByToggleProps()
                          )}
                          scope="col"
                          className=" table-th "
                        >
                          {column.render("Header")}
                          <span>
                            {column.isSorted
                              ? column.isSortedDesc
                                ? " 🔽"
                                : " 🔼"
                              : ""}
                          </span>
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody
                  className="bg-white divide-y divide-slate-100 dark:bg-slate-800 dark:divide-slate-700"
                  {...getTableBodyProps}
                >
                  {page.map((row) => {
                    prepareRow(row);
                    return (
                      <tr
                        {...row.getRowProps()}
                        className=" even:bg-slate-100 dark:even:bg-slate-700"
                      >
                        {row.cells.map((cell) => {
                          return (
                            <td {...cell.getCellProps()} className="table-td">
                              {cell.render("Cell")}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="md:flex md:space-y-0 space-y-5 justify-between mt-6 items-center">
          <div className=" flex items-center space-x-3 rtl:space-x-reverse">
            <span className=" flex space-x-2  rtl:space-x-reverse items-center">
              <span className=" text-sm font-medium text-slate-600 dark:text-slate-300">
                Go
              </span>
              <span>
                <input
                  type="number"
                  className=" form-control py-2"
                  defaultValue={pageIndex + 1}
                  onChange={(e) => {
                    const pageNumber = e.target.value
                      ? Number(e.target.value) - 1
                      : 0;
                    gotoPage(pageNumber);
                  }}
                  style={{ width: "50px" }}
                />
              </span>
            </span>
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Page{" "}
              <span>
                {pageIndex + 1} of {pageOptions.length}
              </span>
            </span>
          </div>
          <ul className="flex items-center  space-x-3  rtl:space-x-reverse">
            <li className="text-xl leading-4 text-slate-900 dark:text-white rtl:rotate-180">
              <button
                className={` ${
                  !canPreviousPage ? "opacity-50 cursor-not-allowed" : ""
                }`}
                onClick={() => previousPage()}
                disabled={!canPreviousPage}
              >
                <Icon icon="heroicons-outline:chevron-left" />
              </button>
            </li>
            {pageOptions.map((page, pageIdx) => (
              <li key={pageIdx}>
                <button
                  href="#"
                  aria-current="page"
                  className={` ${
                    pageIdx === pageIndex
                      ? "bg-slate-900 dark:bg-slate-600  dark:text-slate-200 text-white font-medium "
                      : "bg-slate-100  dark:text-slate-400 text-slate-900  font-normal "
                  }    text-sm rounded leading-[16px] flex h-6 w-6 items-center justify-center transition-all duration-150`}
                  onClick={() => gotoPage(pageIdx)}
                >
                  {page + 1}
                </button>
              </li>
            ))}
            <li className="text-xl leading-4 text-slate-900 dark:text-white rtl:rotate-180">
              <button
                className={` ${
                  !canNextPage ? "opacity-50 cursor-not-allowed" : ""
                }`}
                onClick={() => nextPage()}
                disabled={!canNextPage}
              >
                <Icon icon="heroicons-outline:chevron-right" />
              </button>
            </li>
          </ul>
        </div>
      </Card>
    </>
  );
};

export default ProjectList;
