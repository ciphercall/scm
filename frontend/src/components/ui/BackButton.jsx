import { motion } from "framer-motion";
import { ArrowLeftIcon } from "@heroicons/react/24/solid";
import { useNavigate } from "react-router-dom";

export default function BackButton({ link }) {
  const navigate = useNavigate();

  return (
    <motion.button
      onClick={() => navigate(link)}
      className="flex items-center gap-2 rounded-md bg-gray-700 px-4 py-2 text-white hover:bg-gray-800"
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      transition={{ duration: 0.3 }}
    >
      <motion.div
        animate={{
          x: [0, -4, 0, 4, 0], // left → center → right → center
        }}
        transition={{
          duration: 1.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        <ArrowLeftIcon className="h-4 w-4" />
      </motion.div>
      Back
    </motion.button>
  );
}
