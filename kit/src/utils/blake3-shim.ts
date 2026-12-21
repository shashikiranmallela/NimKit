import {blake3} from '@noble/hashes/blake3'
import {bytesToHex} from '@noble/hashes/utils'
export function hash(input:string|Uint8Array,options:{length?:number}={}){
 const result=blake3(input,{dkLen:options.length||32})
 return {toString:()=>bytesToHex(result)}
}
