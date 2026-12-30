export const samples = [
  {topic:'Binary search time complexity', text:'What is the time complexity of binary search?', options:['O(n)', 'O(log n)', 'O(n²)', 'O(1)'], choice:'B', answer:'O(log n)', detail:'Each comparison halves the remaining search space in a sorted array.'},
  {topic:'HTTP status for “Not Found”', text:'Which HTTP status code means “Not Found”?',options:['200','301','404','500'],choice:'C', answer:'404',detail:'A server returns 404 when it cannot find the requested resource.'},
  {topic:'Check if a string is a palindrome',text:'Write a Python function that checks whether a string is a palindrome. Ignore case.',language:'Python',answer:'def is_palindrome(s):\n    s = s.lower()\n    return s == s[::-1]',detail:'Compare the lowercase string to its reverse. Both time and additional space are O(n).'},
  {topic:'FIFO data structure', text:'Which data structure follows the First In, First Out (FIFO) principle?',options:['Stack','Queue','Tree','Graph'], choice:'B', answer:'Queue', detail:'A queue removes items in the order they were added.'},
  {topic:'Unique column values in SQL', text:'Which SQL keyword returns only unique values?',options:['DISTINCT','GROUP','ORDER','WHERE'],choice:'A',answer:'DISTINCT',detail:'SELECT DISTINCT eliminates duplicate rows from the result.'},
  {topic:'Sum even numbers',text:'Write a Python function to sum all the even numbers in a list.',language:'Python',answer:'def sum_even(nums):\n    return sum(n for n in nums\n               if n % 2 == 0)',detail:'Use a generator to sum the even values in one pass, with O(1) extra space.'},
  {topic:'Number of bits in a byte',text:'How many bits are there in a byte?',options:['2','4','8','16'],choice:'C',answer:'8 bits',detail:'Each bit has two possible values, so an eight-bit byte can represent 256 values.'},
  {topic:'Transport protocol for reliability',text:'Which protocol guarantees reliable, ordered delivery of data?',options:['UDP','IP','ARP','TCP'],choice:'D',answer:'TCP',detail:'TCP tracks the order of data and retransmits lost segments.'}
]
export function sample(number) {
  const s = samples[(number-1) % samples.length]
  return {...s, question:s.text, number:String(number), kind:s.choice ? 'choice':'code'}
}
export function sampleResult(number) {
  return { questions:[sample(number)], sources:[] }
}
