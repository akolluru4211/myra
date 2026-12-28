// Inline, scalable drawings keep examples readable offline and at high zoom.
const figures: Record<string,[string, string[], number[]]> = {
  "Study tracker": ["Minutes studied per day. Two days reach the 20-minute goal.", ["Day 1","Day 2","Day 3"], [10,25,30]],
  "Signal basics": ["Samples per second compared with the tone and its apparent frequency.", ["Tone (Hz)","Rate (Hz)","Alias (Hz)"], [10,12,2]],
  "Systems and filters": ["A three-sample average smooths the peak of 9 to 5.", ["First","Second","Third","Mean"], [2,4,9,5]],
  "Quantitative applications": ["Balance after each year at 10% compound interest.", ["Start","Year 1","Year 2"], [100,110,121]],
  "Data and logic": ["Compare pass percentages using the full class sizes.", ["Class A","Class B","Combined"], [80,30,42.5]],
  "Algorithm design": ["Number of ways to climb each height using steps of one or two.", ["0","1","2","3","4"], [1,1,2,3,5]],
  "Train and evaluate": ["Correct flags belong to both the flagged set and the actual cases.", ["Correct","Flagged","Actual"], [8,10,16]],
  "Summarize data": ["One extreme measurement pulls the mean above the median.", ["A","B","C","D","E"], [2,3,4,5,36]],
  "Reliable devices": ["Time in milliseconds for a 10 ms cycle.", ["Read","Compute","Spare"], [4,2,4]],
  "Build an argument": ["Example form completion times in seconds. Check for a practice effect.", ["Before","After"], [70,50]],
  "Make comparisons": ["Observed success rates in percent.", ["Group A","Group B"], [70,76]],
};

export default function ConceptFigure({title}: {title:string}) {
  if (title === "Graph models" || title === "Trees and graphs") {
    const triangle = title === "Graph models";
    const text = triangle ? "The dashed shortcut connects A directly to C." : "Two paths reach D in two hops from A.";
    return <figure className="my-4">
      <svg viewBox="0 0 320 142" role="img" aria-label={text} className="mx-auto max-w-sm w-full">
        <path d="M38 96L160 30L282 96" stroke="var(--brand)" strokeWidth="3" fill="none"/>
        <path d={triangle ? "M38 96H282" : "M38 96L160 118L282 96"} stroke="var(--brand)" strokeDasharray={triangle ? "6 4" : undefined} strokeWidth="3" fill="none"/>
        {(triangle ? ["A","B","C"] : ["A","B","D","C"]).map((label,i)=>
          <g key={label} transform={`translate(${[38,160,282,160][i]} ${[96,30,96,118][i]})`}>
            <circle r="19" stroke="var(--brand)" fill="var(--brand-wash)"/>
            <text y="6" textAnchor="middle" fill="#0f3d36" fontSize="18">{label}</text>
          </g>)}
      </svg><figcaption>{text}</figcaption>
    </figure>;
  }
  const chart = figures[title];
  if (!chart) return null;
  const [caption,labels,values] = chart;
  const step = 320/values.length;
  return <figure className="my-4">
    <svg role="img" aria-label={labels.map((l,i)=>l+" "+values[i]).join(", ")} viewBox="0 0 320 168" className="mx-auto w-full max-w-md">
      {values.map((value,i)=>{
        const height = value/Math.max(...values)*100;
        return <g key={i} transform={`translate(${step*(i+0.5)} 0)`}>
          <rect x="-18" y={130-height} width="36" height={height} rx="4" fill="var(--brand)"/>
          <text textAnchor="middle" fontSize="16" y={123-height} fill="#0f3d36">{value}</text>
          <text textAnchor="middle" fontSize="15" y="151" fill="#47645b">{labels[i]}</text>
        </g>;
      })}
    </svg>
    <figcaption className="text-center text-sm">{caption}</figcaption>
  </figure>;
}
