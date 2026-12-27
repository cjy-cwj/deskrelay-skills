// Both the CLI and the offline page use this exact pipeline.
export function workbook(tools,template) {
  const {parseCaptions,captionQuestions,parseBank,parseResponses,evaluateBank,
    sourceQuestion,page,handoff,materials,beginReview,faceRows,paperCode,matchPaper,answerCard,checksum}=tools;
  function paper(questions) {
    const faces=faceRows(questions);
    return {faces,code:paperCode(faces,checksum)};
  }
  // Card-only exports never construct a private worksheet or answer key.
  function publicCard(questions) {
    const {faces,code}=paper(questions);
    return {code,total:faces.length,html:answerCard(faces,code,template)};
  }
  function createCard(bank) {
    return publicCard(parseBank(bank));
  }
  function createCaptionCard(text,terms) {
    return publicCard(captionQuestions(parseCaptions(text),terms));
  }
  async function collectCards(bank,files,progress) {
    const questions=parseBank(bank);
    const {faces,code}=paper(questions);
    return tools.countReturns(files,questions,faces,code,{
      validateDraft:tools.validateDraft,evaluateBank
    },progress);
  }
  function prepare(questions,answers,filename) {
    if(answers!==null && (typeof answers!=='string'||!answers.trim())) throw Error('请填写作答，或选择「题库出卷」。');
    const {faces,code}=paper(questions);
    if(answers!==null)matchPaper(filename,code);
    const picked=answers===null?null:parseResponses(answers,questions);
    const report=evaluateBank(questions,picked);
    const result=materials(questions,report,{page,handoff,sourceQuestion});
    const card=answerCard(faces,code,template);
    // Put the two shareable files first. Neither has a solution field.
    const files=new Map([['worksheet.html',result.files.get('worksheet.html')],['answer-card.html',card]]);
    for(const [name,data] of result.files)files.set(name,data);
    // Keep the exact question order in the owner's ZIP so returned cards
    // can still be graded if the original spreadsheet changes later.
    const bank=JSON.stringify({questions:questions.map(sourceQuestion)})+'\n';
    if(new TextEncoder().encode(bank).length>1048576)throw Error('生成的配套题库超过 1 MiB，请将练习分成两组。');
    files.set('questions.json',bank);
    result.files=files;
    result.code=code;
    result.review=beginReview(questions,report,{parseResponses,evaluateBank});
    return result;
  }
  function createPacket(bank,answers=null,filename='') {
    return prepare(parseBank(bank),answers,filename);
  }
  function createCaptionPacket(text,terms,answers=null,filename='') {
    const cues=parseCaptions(text);
    const questions=captionQuestions(cues,terms);
    return prepare(questions,answers,filename);
  }
  return {createPacket,createCaptionPacket,createCard,createCaptionCard,collectCards};
}
