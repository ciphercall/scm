import { numToWords } from "num-to-words";

export const convertAmountIntoWords = (amount) => {
    const num = parseInt(amount, 10);
    return `${numToWords(num)} taka only`;
  };