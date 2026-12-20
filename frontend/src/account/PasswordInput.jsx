import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function PasswordInput({ label, className, ...props }) {
  const [shown, setShown] = useState(false)
  return <>
    <input {...props} type={shown ? 'text' : 'password'} className={className + ' pr-12'} />
    <button type="button" onClick={() => setShown(!shown)}
      aria-label={(shown ? 'Hide ' : 'Show ') + label}
      className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-teal-700">
      {shown ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  </>
}
