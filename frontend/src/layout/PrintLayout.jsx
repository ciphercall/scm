import React, { useEffect, Suspense, Fragment, useRef } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import Header from '@/components/partials/header';
import Sidebar from '@/components/partials/sidebar';
import Settings from '@/components/partials/settings';
import useWidth from '@/hooks/useWidth';
import useSidebar from '@/hooks/useSidebar';
import useContentWidth from '@/hooks/useContentWidth';
import useMenulayout from '@/hooks/useMenulayout';
import useMenuHidden from '@/hooks/useMenuHidden';
import Footer from '@/components/partials/footer';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import MobileMenu from '../components/partials/sidebar/MobileMenu';
import useMobileMenu from '@/hooks/useMobileMenu';
import MobileFooter from '@/components/partials/footer/MobileFooter';
import { ToastContainer } from 'react-toastify';
import { useSelector } from 'react-redux';
import Loading from '@/components/Loading';
import { motion, AnimatePresence } from 'framer-motion';

let printStylesPromise;

const loadPrintStyles = () => {
  if (!printStylesPromise) {
    printStylesPromise = import('../assets/scss/components/_print.scss');
  }

  return printStylesPromise;
};

const PrintLayout = () => {
  const { width, breakpoints } = useWidth();
  const [collapsed] = useSidebar();
  const navigate = useNavigate();
  const { isAuth, user } = useSelector(state => state.auth);

  useEffect(() => {
    void loadPrintStyles();
  }, []);

  useEffect(() => {
    if (!isAuth || !user) {
      navigate('/');
    }
  }, [isAuth, navigate, user]);
  const switchHeaderClass = () => {
    if (menuType === 'horizontal' || menuHidden) {
      return 'ltr:ml-0 rtl:mr-0';
    } else if (collapsed) {
      return 'ltr:ml-[72px] rtl:mr-[72px]';
    } else {
      return 'ltr:ml-[248px] rtl:mr-[248px]';
    }
  };
  // content width
  const [contentWidth] = useContentWidth();
  const [menuType] = useMenulayout();
  const [menuHidden] = useMenuHidden();
  // mobile menu
  const [mobileMenu, setMobileMenu] = useMobileMenu();
  const nodeRef = useRef(null);

  return (
    <>
      <div className={`content-wrapper transition-all duration-150 `}>
        {/* md:min-h-screen will h-full*/}
        <div className='page-content page-min-height overflow-x-auto print:overflow-hidden'>
          <div>
            <Suspense fallback={<Loading />}>
              <motion.div
                key={location.pathname}
                initial='pageInitial'
                animate='pageAnimate'
                exit='pageExit'
                variants={{
                  pageInitial: {
                    opacity: 0,
                    y: 50
                  },
                  pageAnimate: {
                    opacity: 1,
                    y: 0
                  },
                  pageExit: {
                    opacity: 0,
                    y: -50
                  }
                }}
                transition={{
                  type: 'tween',
                  ease: 'easeInOut',
                  duration: 0.5
                }}
              >
                {/* <Breadcrumbs /> */}
                {<Outlet />}
              </motion.div>
            </Suspense>
          </div>
        </div>
      </div>
      {width < breakpoints.md && <MobileFooter />}
      {width > breakpoints.md && <Footer />}
    </>
  );
};

export default PrintLayout;
