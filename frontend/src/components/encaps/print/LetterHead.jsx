import GenericLetterHead from '@/components/ui/print/GenericLetterHead';
import logo from '../../../assets/images/logo/scm-logo.png';

import React from 'react';

const LetterHead = () => {
  return (
    <GenericLetterHead
      logo={logo}
      name='Supply Chain'
      line1='OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar,Dhaka-1217.
  01705-478819 (Office) 09611-525236 (IP)'
      line2='FEED MILL: Soling Bazar,Garobazar, Ghatail, Tangail, Mobile : 01705-463366'
    />
  );
};

export default LetterHead;
// import React from "react";
// import logo from "../../../assets/images/logo/scm-logo.png";

// const LetterHead = () => {
//   return (
//     <div className="letterhead">
//       {/* Logo Section */}
//       <div className="logo-container">
//         <img src={logo} alt="Company Logo" className="logo" />
//       </div>

//       {/* Company Info */}
//       <div className="company-info">
//         <h2 className="company-name">Supply Chain</h2>
//         <p className="company-line">
//           OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.  
//           <br />
//           01705-478819 (Office) | 09611-525236 (IP)
//         </p>
//         <p className="company-line">
//           FEED MILL: Soling Bazar, Garobazar, Ghatail, Tangail.  
//           <br />
//           Mobile: 01705-463366
//         </p>
//       </div>

//       {/* CSS for styling */}
//       <style>
//         {`
//           .letterhead {
//             display: flex;
//             align-items: center;
//             justify-content: space-between;
//             border-bottom: 2px solid black;
//             padding-bottom: 8px;
//             margin-bottom: 10px;
//             text-align: center;
//           }

//           .logo-container {
//             flex: 1;
//             text-align: left;
//           }

//           .logo {
//             max-width: 100px;
//             height: auto;
//           }

//           .company-info {
//             flex: 3;
//             text-align: center;
//           }

//           .company-name {
//             font-size: 18px;
//             font-weight: bold;
//             margin: 0;
//             color: #333;
//           }

//           .company-line {
//             font-size: 12px;
//             margin: 3px 0;
//             color: #555;
//           }

//           @media print {
//             .letterhead {
//               border-bottom: 1px solid black;
//               text-align: center;
//             }
//             .logo {
//               max-width: 70px;
//             }
//             .company-name {
//               font-size: 14px;
//             }
//             .company-line {
//               font-size: 10px;
//             }
//           }
//         `}
//       </style>
//     </div>
//   );
// };

// export default LetterHead;
