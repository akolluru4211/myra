CREATE TABLE IF NOT EXISTS public.myra_reviewed_answers (
  question_key text PRIMARY KEY,
  answer text NOT NULL CHECK (length(answer) BETWEEN 1 AND 3000)
);

ALTER TABLE public.myra_reviewed_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.myra_reviewed_answers FROM anon, authenticated;
GRANT SELECT ON public.myra_reviewed_answers TO anon, authenticated;
CREATE POLICY "Read reviewed Myra answers" ON public.myra_reviewed_answers
  FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.myra_reviewed_answers (question_key, answer) VALUES
  ('what is big o notation', 'Big O describes an asymptotic upper bound on how a function grows. In algorithm analysis, it often describes time or memory as input size increases. One loop that visits each of n items takes O(n) time if each iteration takes constant time. Two nested loops that each visit n items take O(n²) time under the same assumption.'),
  ('what is the star method', 'STAR stands for Situation, Task, Action, and Result. Briefly set the scene, explain what you needed to achieve, describe what you personally did, and finish with the outcome. Include a measured result when you have one.'),
  ('what is binary search', 'Binary search finds a target in sorted data by comparing it with the middle element and discarding the half where it cannot be. With constant-time access to the middle element, it takes O(log n) comparisons. Use a clear condition to stop when the search range is empty.')
ON CONFLICT (question_key) DO NOTHING;

-- Chat usage and answers are written by the server alongside quota reservations.
DROP POLICY IF EXISTS "Server records Myra chat interactions" ON public.myra_interactions;
CREATE POLICY "Server records Myra chat interactions" ON public.myra_interactions
  AS RESTRICTIVE FOR INSERT TO anon, authenticated
  WITH CHECK (feature_context <> 'ask_myra');
