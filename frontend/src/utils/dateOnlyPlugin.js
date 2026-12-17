/**
 * dayjs plugin that parses bare "YYYY-MM-DD" strings in the browser's local
 * time zone instead of as UTC midnight.
 *
 * Install after dayjs/plugin/customParseFormat in src/main.jsx.
 */
export default function dateOnlyParse(option, dayjsClass, dayjsFactory) {
  const proto = dayjsClass.prototype;
  const oldParse = proto.parse;

  proto.parse = function (cfg) {
    const date = cfg.date;

    if (
      typeof date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) &&
      cfg.args.length < 2
    ) {
      cfg.args[1] = "YYYY-MM-DD";
    }

    return oldParse.call(this, cfg);
  };
}
