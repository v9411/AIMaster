import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

// @ts-ignore
const pdf = require('pdf-parse');

interface KeywordEntry {
  id: string;
  text: string;
  enabled: boolean;
}

export async function GET() {
  try {
    const minutesDir = path.join(process.cwd(), 'storage', 'uploads', 'minutes');
    const keywordsPath = path.join(process.cwd(), 'data', 'keywords.json');
    
    // Read keywords
    let keywordList: string[] = [];
    if (fs.existsSync(keywordsPath)) {
      const rawKeywords = fs.readFileSync(keywordsPath, 'utf8');
      const keywordsData: KeywordEntry[] = JSON.parse(rawKeywords);
      
      keywordsData.filter(k => k.enabled).forEach(k => {
        const words = k.text.split(',').map(w => w.trim()).filter(w => w.length > 0);
        keywordList.push(...words);
      });
      // Deduplicate
      keywordList = [...new Set(keywordList)];
    }

    if (keywordList.length === 0) {
      return NextResponse.json({ success: false, message: '등록된 키워드가 없습니다.' });
    }

    if (!fs.existsSync(minutesDir)) {
      return NextResponse.json({ success: false, message: '회의록 폴더가 존재하지 않습니다.' });
    }

    const files = fs.readdirSync(minutesDir).filter(f => f.toLowerCase().endsWith('.pdf'));
    
    const results = [];

    for (const file of files) {
      const filePath = path.join(minutesDir, file);
      const dataBuffer = fs.readFileSync(filePath);
      
      try {
        const data = await pdf(dataBuffer);
        const text = data.text;
        
        const matchedKeywords = keywordList.filter(keyword => text.includes(keyword));
        
        // Find sentences for matched keywords
        const sentences = text.split(/(?<=[.!?])\s+/);
        const keywordSentences: Record<string, string[]> = {};
        
        matchedKeywords.forEach(kw => {
          keywordSentences[kw] = sentences.filter((s: string) => s.includes(kw)).slice(0, 3); // max 3 sentences per keyword to keep it short
        });

        results.push({
          file,
          matchedCount: matchedKeywords.length,
          matchedKeywords,
          keywordSentences
        });
      } catch (err) {
        console.error(`Error parsing ${file}:`, err);
        results.push({
          file,
          error: 'PDF 파싱 실패'
        });
      }
    }

    return NextResponse.json({
      success: true,
      keywordsScanned: keywordList.length,
      results
    });
    
  } catch (error: any) {
    console.error('Minutes parse error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
