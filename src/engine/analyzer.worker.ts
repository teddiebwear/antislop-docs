import { analyzeChapterText, AnalyzePayload } from './analyzer';

self.onmessage = (event: MessageEvent<AnalyzePayload>) => {
  const result = analyzeChapterText(event.data);
  self.postMessage(result);
};
