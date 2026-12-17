import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "@/components/ui/Icon";
import Card from "@/components/ui/Card";
import BasicArea from "../chart/appex-chart/BasicArea";
import Button from "../../components/ui/Button";
import dayjs from "dayjs";
// import images
import ProfileImage from "@/assets/images/users/user-1.jpg";
import KeyValuePair from "@/components/ui/KeyValuePair";
import DealerService from "@/services/DealerService";
import Loading from "@/components/Loading";
import {
  FaArrowAltCircleRight,
  FaFileInvoice,
  FaFileInvoiceDollar,
  FaNewspaper,
  FaRegArrowAltCircleRight,
} from "react-icons/fa";
// import OverviewContent from '@/components/dealerDetails/OverviewContent';
// import DealerInfoDetails from '@/components/dealerDetails/DealerDetails';
// import DealerSalesContent from '@/components/dealerDetails/Sales';

import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
// } from "react-icons/fa";
import OverviewContent from "@/components/dealerDetails/OverviewContent";
import DealerInfoDetails from "@/components/dealerDetails/DealerDetails";
import DealerSalesContent from "@/components/dealerDetails/Sales";
import DealerPaymentContent from "@/components/dealerDetails/PaymentDetails";
import StatementContent from "@/components/dealerDetails/StatementContent";
import DetailTransactions from "@/components/dealerDetails/DetailTransactions";

export const ProfileInfoCard = ({ icon, name, value }) => {
  return (
    <>
      <li className="flex space-x-3 rtl:space-x-reverse">
        <div className="flex-none text-2xl text-slate-600 dark:text-slate-300">
          {icon}
        </div>
        <div className="flex-1">
          <div className="mb-1 text-xs uppercase leading-[12px] text-slate-500 dark:text-slate-300">
            {name?.toUpperCase()}
          </div>
          <a className="text-base text-slate-600 dark:text-slate-50">{value}</a>
        </div>
      </li>
    </>
  );
};

const DealerDetails = () => {
  const params = useParams();
  const { id } = params;

  const [activeTab, setActiveTab] = useState("dealerOverview");
  const [loading, setLoading] = useState(false);

  const dispatch = useDispatch();

  function print() {
    window.print();
  }
  const [details, setDetails] = useState(null);

  async function getOne(id) {
    setLoading(true);
    try {
      const data = await new DealerService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
    setLoading(false);
  }

  // useEffect(() => {
  //   getOne(id);
  // }, []);

  useEffect(() => {
    getOne(id);
    dispatch(handleSidebarCollapsed(true));
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, [dispatch]);

  if (loading) return <Loading />;

  // console.log('details', details);

  return (
    <>
      <div className="flex justify-end">
        <Link to="/dealers">
          <Button
            text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500"
          />
        </Link>
      </div>
      <main className="flex flex-col bg-white dark:bg-gray-800 md:flex-row">
        <section className="ml-4 mt-4 h-full flex-1 rounded border border-gray-400 bg-slate-200 p-3 dark:border dark:border-blue-700 dark:bg-transparent md:flex-[24%]">
          <div className="flex flex-col items-center gap-3 py-6">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-black-500 p-2">
              <p className="text-3xl font-bold text-white">AM</p>
            </div>
            <div className="space-y-1 text-center">
              <p className="font-semibold">Abdul Momen Ltd.</p>
              <p className="text-sm">ABA/RG/TG</p>
              <p className="text-sm">124553332</p>
            </div>
            <p>Comilla, Bangladesh</p>
            <div className="mt-3 flex w-full flex-col gap-3">
              <div className="flex w-full items-center justify-start gap-4 rounded border border-gray-600 py-1">
                <div className="flex items-center gap-1 pl-4">
                  <FaNewspaper size={16} />
                  <p>Journal Entry</p>
                  <FaRegArrowAltCircleRight />
                </div>
                <p>1</p>
              </div>
              <div className="flex w-full items-center justify-start gap-4 rounded border border-gray-600 py-1">
                <div className="flex items-center gap-1 pl-4">
                  <FaFileInvoiceDollar size={16} />
                  <p>Purchase Invoice</p>
                  <FaRegArrowAltCircleRight />
                </div>
                <p>10</p>
              </div>
              <div className="flex w-full items-center justify-start gap-4 rounded border border-gray-600 py-1">
                <div className="flex items-center gap-1 pl-4">
                  <FaFileInvoice size={16} />
                  <p>Sales Invoice</p>
                  <FaRegArrowAltCircleRight />
                </div>
                <p>3</p>
              </div>
              <div className="flex w-full items-center justify-start gap-4 rounded border border-gray-600 py-1">
                <div className="flex items-center gap-1 pl-4">
                  <FaFileInvoice size={16} />
                  <p>Sales Return</p>
                  <FaRegArrowAltCircleRight />
                </div>
                <p>6</p>
              </div>
            </div>
          </div>
        </section>

        <section className="flex-1 md:flex-[76%]">
          <div class="w-full p-3 pl-6 pr-6">
            <div class="relative right-0">
              <ul
                className="relative flex list-none flex-wrap gap-2 rounded-md bg-slate-200 px-1.5 py-1.5 dark:bg-gray-700"
                role="list"
              >
                {/* Dealer Overview Tab */}
                <li className="z-30 flex-auto text-center">
                  <a
                    className={`z-30 mb-0 flex w-full cursor-pointer items-center justify-center rounded-md border-0 px-0 py-2 text-sm transition-all ease-in-out ${
                      activeTab === "dealerOverview"
                        ? "bg-white text-gray-700 dark:bg-black-800 dark:text-gray-400"
                        : "text-gray-700 dark:text-gray-400"
                    }`}
                    onClick={() => setActiveTab("dealerOverview")}
                    role="tab"
                    aria-selected={activeTab === "dealerOverview"}
                  >
                    Partner Info
                  </a>
                </li>

                {/* Overview Tab */}
                <li className="z-30 flex-auto text-center">
                  <a
                    className={`z-30 mb-0 flex w-full cursor-pointer items-center justify-center rounded-md border-0 px-0 py-2 text-sm transition-all ease-in-out ${
                      activeTab === "overview"
                        ? "bg-white text-gray-700 dark:bg-black-800 dark:text-gray-400"
                        : "text-gray-700 dark:text-gray-400"
                    }`}
                    onClick={() => setActiveTab("overview")}
                    role="tab"
                    aria-selected={activeTab === "overview"}
                  >
                    Overview
                  </a>
                </li>

                {/* Purchase/Sales Tab */}
                <li className="z-30 flex-auto text-center">
                  <a
                    className={`z-30 mb-0 flex w-full cursor-pointer items-center justify-center rounded-md border-0 px-0 py-2 text-sm transition-all ease-in-out ${
                      activeTab === "purchase_sales"
                        ? "bg-white text-gray-700 dark:bg-black-800 dark:text-gray-400"
                        : "text-gray-700 dark:text-gray-400"
                    }`}
                    onClick={() => setActiveTab("purchase_sales")}
                    role="tab"
                    aria-selected={activeTab === "purchase_sales"}
                  >
                    Sales
                  </a>
                </li>

                {/* Payment/Receipt Tab */}
                <li className="z-30 flex-auto text-center">
                  <a
                    className={`z-30 mb-0 flex w-full cursor-pointer items-center justify-center rounded-md border-0 px-0 py-2 text-sm transition-all ease-in-out ${
                      activeTab === "payment_receipts"
                        ? "bg-white text-gray-700 dark:bg-black-800 dark:text-gray-400"
                        : "text-gray-700 dark:text-gray-400"
                    }`}
                    onClick={() => setActiveTab("payment_receipts")}
                    role="tab"
                    aria-selected={activeTab === "payment_receipts"}
                  >
                    Payment/Receipt
                  </a>
                </li>

                {/* Statement Tab */}
                <li className="z-30 flex-auto text-center">
                  <a
                    className={`z-30 mb-0 flex w-full cursor-pointer items-center justify-center rounded-md border-0 px-0 py-2 text-sm transition-all ease-in-out ${
                      activeTab === "statement"
                        ? "bg-white text-gray-700 dark:bg-black-800 dark:text-gray-400"
                        : "text-gray-700 dark:text-gray-400"
                    }`}
                    onClick={() => setActiveTab("statement")}
                    role="tab"
                    aria-selected={activeTab === "statement"}
                  >
                    Statement
                  </a>
                </li>

                {/* Detail Transactions Tab */}
                <li className="z-30 flex-auto text-center">
                  <a
                    className={`z-30 mb-0 flex w-full cursor-pointer items-center justify-center rounded-md border-0 px-0 py-2 text-sm transition-all ease-in-out ${
                      activeTab === "detail_transactions"
                        ? "bg-white text-gray-700 dark:bg-black-800 dark:text-gray-400"
                        : "text-gray-700 dark:text-gray-400"
                    }`}
                    onClick={() => setActiveTab("detail_transactions")}
                    role="tab"
                    aria-selected={activeTab === "detail_transactions"}
                  >
                    Detail Transactions
                  </a>
                </li>
              </ul>
            </div>
            {/* Tab Content */}
            <div className="">
              {activeTab === "dealerOverview" && (
                <DealerInfoDetails details={details} />
              )}
              {activeTab === "overview" && <OverviewContent />}
              {activeTab === "purchase_sales" && <DealerSalesContent />}
              {activeTab === "payment_receipts" && <DealerPaymentContent />}
              {activeTab === "statement" && <StatementContent />}
              {activeTab === "detail_transactions" && <DetailTransactions />}
            </div>
          </div>
        </section>
      </main>
    </>
  );
};

export default DealerDetails;
