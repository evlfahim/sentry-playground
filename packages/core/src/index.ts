export {
  executeRegex,
  type RegexResult,
  type RegexMatch,
  type RegexOptions,
} from './regex/execute.js';

export {
  analyzeRegex,
  type RegexAnalysis,
  type RegexExplanation,
  type RegexComponent,
} from './regex/analyze.js';

export {
  parseJSON,
  stringifyJSON,
  type JSONParseResult,
} from './json/parse.js';

export {
  queryJSONPath,
  queryWithJq,
  type JSONPathQueryResult,
  type JSONPathOptions,
} from './jsonpath/query.js';

export {
  convertToTypeScript,
  type TSConversionResult,
  type TSConversionOptions,
} from './typescript/convert.js';
