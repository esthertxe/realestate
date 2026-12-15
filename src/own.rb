# encoding: UTF-8
# Esther's own listings, from the "Own …" tabs of the listings Google Sheet ("OWN Resi", "Own Comm/Indus").
#
# Own.pull(link)  downloads every tab whose name starts with "Own" and saves listings/own.csv, without the Unit and
#                 Picture Folder columns and without unit numbers in the remarks (this repository is public).
#                 The full rows, with Picture Folder, go to assets/own-sheet.csv, which stays on the Mac.
# Own.photos      (Mac only) copies the photos in each row's Picture Folder into assets/listings/<slug>/.
# Own.load        turns listings/own.csv into listings for src/listings.rb.
#
# listings/own-text.json holds hand-written wording per listing (description, highlights, photo descriptions...).
# The description, summary and highlights in it are used only while the sheet's Remarks are unchanged
# (its "remarks" field); once the Remarks change, the page is written from the sheet again.
require "csv"
require "json"
require "date"
require "fileutils"
require_relative "space"

module Own
  module_function

  FILE = "listings/own.csv"
  PRIVATE = "assets/own-sheet.csv"
  TEXT = "listings/own-text.json"
  PUBLIC_DROP = /\A(unit|picture folder|photos?)\z/i

  def get(url)
    require "net/http"
    uri = URI(url)
    5.times do
      res = Net::HTTP.get_response(uri)
      if res.is_a?(Net::HTTPRedirection) then uri = URI(res["location"]); next end
      abort "Google Sheet download failed (HTTP #{res.code})" unless res.code == "200"
      return res.body.force_encoding("UTF-8").sub("﻿", "")
    end
    abort "Google Sheet download failed (too many redirects)"
  end

  def pull(link)
    id = link[%r{/spreadsheets/d/([\w-]+)}, 1] or abort "Not a Google Sheets link"
    view = get("https://docs.google.com/spreadsheets/d/#{id}/htmlview")
    tabs = view.scan(/name: "([^"]+)", pageUrl: "[^"]*?gid=(\d+)/).map { |n, g| [n.gsub("\\/", "/"), g] }.uniq
    tabs = tabs.select { |n, _| n.strip =~ /\Aown\b/i }
    abort "No tabs starting with \"Own\" found in the sheet" if tabs.empty?
    rows = []
    tabs.each do |name, gid|
      body = get("https://docs.google.com/spreadsheets/d/#{id}/export?format=csv&gid=#{gid}")
      abort "The Google Sheet is not public: share it as 'Anyone with the link: Viewer'" if body.lstrip.start_with?("<")
      data = CSV.parse(body)
      head = data.shift.map { |x| x.to_s.strip.sub(/:\z/, "") }
      data.each do |r|
        h = {}
        head.each_with_index { |k, i| h[k] = r[i].to_s.strip unless k.empty? || h.key?(k) }
        next if Space.clean(name_of(h)).nil? || Space.clean(h["Available For"]).nil?
        rows << { "Tab" => name.strip }.merge(h)
      end
    end
    # Keep each listing's first-listed date, and its updated date unless the row changed
    today = Date.today.to_s
    old = read(FILE)
    old_by = Hash[slugs(old).zip(old)]
    sig = ->(x) { x.reject { |k, _| k =~ /\A(listed|updated|tab)\z/i || k =~ PUBLIC_DROP }
                   .map { |k, v| [k, k =~ /\Aremarks/i ? no_units(Space.clean(v)) : Space.clean(v)] }.reject { |_, v| v.nil? }.sort }
    rows.zip(slugs(rows)).each do |r, slug|
      o = old_by[slug] || {}
      r["Listed"] = o["Listed"] || today
      r["Updated"] = o["Updated"] && sig.(o) == sig.(r) ? o["Updated"] : today
    end
    cols = rows.flat_map(&:keys).uniq
    FileUtils.mkdir_p("assets")
    File.write(PRIVATE, CSV.generate { |c| c << cols; rows.each { |r| c << cols.map { |k| r[k] } } })
    pub = cols.reject { |k| k =~ PUBLIC_DROP }
    out = CSV.generate { |c| c << pub; rows.each { |r| c << pub.map { |k| k =~ /\Aremarks/i ? no_units(Space.clean(r[k])) : r[k] } } }
    if File.exist?(FILE) && File.read(FILE, encoding: "UTF-8") == out
      puts "Own listings: no changes (#{rows.size} rows)"
    else
      File.write(FILE, out)
      puts "Own listings: #{rows.size} rows saved to #{FILE}"
    end
  end

  def name_of(r) %w[Project Building Name].map { |k| Space.clean(r[k]) }.compact.first end
  def col(r, re) r.keys.select { |x| x.to_s =~ re }.map { |k| Space.clean(r[k]) }.compact.first end
  # Remarks are kept as written unless they mention a unit number; then only those phrases go
  def no_units(t) t && (t =~ Space::UNIT_NO || t =~ Space::INTERNAL) ? Space.strip_units(t) : t end

  def read(path)
    File.exist?(path) ? CSV.read(path, encoding: "UTF-8", headers: true).map(&:to_h) : []
  end

  # The same slug on the Mac and on GitHub: building, size and deal (never the unit)
  def slugs(rows)
    used = Hash.new(0)
    rows.map do |r|
      deal = col(r, /\Aavailable for/i).to_s =~ /lease|rent/i ? "lease" : "sale"
      base = Space.slugify("#{name_of(r)} #{Space.number(col(r, /\Asize/i)).to_i} sqft for #{deal}")
      used[base] += 1
      used[base] > 1 ? "#{base}-#{used[base]}" : base
    end
  end

  def subtype(type, zoning)
    t = type.to_s.sub(/\Aresidential,\s*/i, "").strip
    return "Cluster house" if t =~ /cluster/i
    return "Industrial (#{zoning.upcase})" if t =~ /industrial/i && zoning.to_s =~ /\Ab[12]\z/i
    t.empty? ? "Property" : t
  end

  def tenure(lease, from)
    return "Freehold" if lease.to_s =~ /free/i
    yrs = lease.to_s[/\d+/] or return nil
    from = Space.clean(from)
    if from && from =~ /[a-z]/i && (d = (Date.parse(from) rescue nil)) then from = d.strftime("%-d %B %Y") end
    "#{yrs}-year leasehold#{from ? " from #{from}" : ""}"
  end

  def money_n(n) n.to_i.to_s.reverse.scan(/\d{1,3}/).join(",").reverse end

  def load
    rows = read(FILE)
    return [] if rows.empty?
    text = File.exist?(TEXT) ? JSON.parse(File.read(TEXT, encoding: "UTF-8")) : {}
    list = rows.zip(slugs(rows)).map do |r, slug|
      tab = r["Tab"].to_s
      deal = slug.end_with?("for-lease") || slug =~ /for-lease-\d+\z/ ? "lease" : "sale"
      type_raw = col(r, /\Atype/i)
      zoning = col(r, /\Azoning/i).to_s[/\AB[12]\z/i]
      type = if tab =~ /resi/i then "residential"
             elsif "#{type_raw} #{zoning}" =~ /industrial|warehouse|factory|\bb[12]\b|business park/i then "industrial"
             else "commercial" end
      size = Space.number(col(r, /\Asize/i)).to_i
      price = Space.number(col(r, /\Aasking price/i)).to_i
      area = col(r, /\Aarea/i)
      postal = area.to_s[/Singapore\s+(\d{6})/i, 1]
      address = postal || area.to_s =~ /\A\d/ ? area.to_s.sub(/,?\s*Singapore\s*\d{6}\z/i, "").strip : area
      remarks = no_units(col(r, /\Aremarks/i))
      paras = remarks ? remarks.split(/(?<=[.;])\s+/).reject { |s| s =~ /asking psf|per sq ?ft per month|\Amonthly rent\.?\z/i } : []
      fac = col(r, /\Afacilities/i).to_s.sub(/\A[^:]{0,40}:\s*/, "").split(/\s*[,;]\s*/).map { |f| f.sub(/\A(\w)/) { $1.upcase } }.reject(&:empty?)
      avail = col(r, /\Aavailability/i)
      avail = Date.parse(avail).strftime("%-d %B %Y") if avail && avail =~ /\d{4}/ && (Date.parse(avail) rescue nil)
      avail, status = avail ? Space.availability(avail) : [nil, "available"]
      l = {
        "slug" => slug, "own" => true, "type" => type, "deal" => deal, "status" => status,
        "name" => name_of(r), "subtype" => subtype(type_raw, zoning), "zoning" => zoning,
        "address" => address, "postal_code" => postal, "district" => postal ? nil : area,
        "price" => price, "size_sqft" => size > 0 ? size : nil,
        "bedrooms" => Space.number(col(r, /\Ano\.? of rooms|bedrooms?\z/i))&.to_i,
        "bathrooms" => Space.number(col(r, /bath/i))&.to_i,
        "tenure" => tenure(col(r, /\Alease \(yrs\)|\Atenure/i), col(r, /lease commencement/i)),
        "top" => Space.number(col(r, /\Atop\z/i))&.to_i, "available" => avail,
        "facing" => col(r, /facing/i), "mcst" => (m = Space.number(col(r, /mcst|maintenance/i))) ? m.to_i : nil,
        "units_total" => col(r, /number of units/i),
        "summary" => "#{name_of(r)} #{subtype(type_raw, zoning).sub(/\A\w/) { |c| c.downcase }} for #{deal}: #{size > 0 ? "#{money_n(size)} sq ft, " : ""}S$#{money_n(price)}#{deal == "lease" ? " a month" : ""}.",
        "description" => paras.empty? ? nil : [paras.join(" ")],
        "facilities" => fac.empty? ? nil : fac,
        "listed" => r["Listed"] || Date.today.to_s, "updated" => r["Updated"] || Date.today.to_s
      }
      if (t = text[slug])
        same = t["remarks"].nil? || t["remarks"] == remarks
        t.each do |k, v|
          next if k == "remarks"
          next if !same && %w[description summary highlights mrt available].include?(k)
          l[k] = v
        end
      end
      l.reject { |_, v| v.nil? || v == "" }
    end
    # A unit listed for both sale and lease: the asking rent fills in the sale page's rental estimate
    list.each do |l|
      next unless l["deal"] == "sale" && !l["expected_rent"]
      rent = list.find { |x| x["deal"] == "lease" && x["name"] == l["name"] && x["size_sqft"] == l["size_sqft"] }
      l["expected_rent"] = rent["price"] if rent && rent["price"].to_i > 0
    end
    list
  end

  # Mac only: Picture Folder -> assets/listings/<slug>/. A folder is copied again only when its files change,
  # so photos tidied by hand in assets/listings/<slug>/ stay as they are until then.
  def photos
    rows = read(PRIVATE)
    return if rows.empty?
    root = File.dirname(Dir.pwd)  # the folder that holds this project ("NEW/Own Listings/..." in the sheet)
    rows.zip(slugs(rows)).each do |r, slug|
      raw = col(r, /\Apicture folder/i) or next
      dir = [raw, File.join(root, raw), File.join(Dir.pwd, raw)].find { |d| File.directory?(d) }
      unless dir
        warn "Own listings: picture folder not found for #{name_of(r)}: #{raw}"
        next
      end
      srcs = Dir.glob(File.join(dir, "*")).select { |f| f =~ /\.(jpe?g|png|heic|webp)\z/i }.sort
      next if srcs.empty?
      out = "assets/listings/#{slug}"
      stamp = srcs.map { |f| "#{File.basename(f)} #{File.size(f)} #{File.mtime(f).to_i}" }.join("\n")
      next if File.exist?("#{out}/.source") && File.read("#{out}/.source", encoding: "UTF-8") == stamp
      FileUtils.rm_rf(out)
      FileUtils.mkdir_p(out)
      srcs.each_with_index { |f, i| FileUtils.cp(f, format("%s/%02d%s", out, i + 1, File.extname(f).downcase)) }
      File.write("#{out}/.source", stamp)
      FileUtils.rm_rf("img/listings/#{slug}")
      puts "Own listings: #{srcs.size} photos copied for #{name_of(r)}"
    end
  end
end
