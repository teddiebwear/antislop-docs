import { useEffect, useRef, useState } from 'react';
import {
  AnalysisResult,
  CustomStyleRule,
  DocumentType,
  FigureItem,
  ReferenceItem,
  UiLanguage,
} from '../types/thesis';
import { AnalyzePayload } from '../engine/analyzer';

export function useThesisAnalyzer(
  chapterId: string,
  chapterTitle: string,
  documentType: DocumentType,
  plainText: string,
  references: ReferenceItem[],
  figures: FigureItem[],
  allCitedKeysAcrossDoc: string[],
  ignoredDiagnostics: string[] = [],
  customDictionary: string[] = [],
  customRules: CustomStyleRule[] = [],
  uiLanguage: UiLanguage = 'id'
) {
  const workerRef = useRef<Worker | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  useEffect(() => {
    const worker = new Worker(
      new URL('../engine/analyzer.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<AnalysisResult>) => {
      setResult(event.data);
      setIsAnalyzing(false);
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!workerRef.current) return;
    setIsAnalyzing(true);
    const timer = window.setTimeout(() => {
      const payload: AnalyzePayload = {
        chapterId,
        chapterTitle,
        documentType,
        uiLanguage,
        plainText,
        references,
        figures,
        allCitedKeysAcrossDoc,
        ignoredDiagnostics,
        customDictionary,
        customRules,
      };
      workerRef.current?.postMessage(payload);
    }, 150);

    return () => window.clearTimeout(timer);
  }, [
    chapterId,
    chapterTitle,
    documentType,
    uiLanguage,
    plainText,
    references,
    figures,
    allCitedKeysAcrossDoc,
    ignoredDiagnostics,
    customDictionary,
    customRules,
  ]);

  return { result, isAnalyzing };
}
